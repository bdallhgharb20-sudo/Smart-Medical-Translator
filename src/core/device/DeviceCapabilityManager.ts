import { DeviceProfile, DeviceTier, PerformanceMode } from '../../types';

class DeviceCapabilityManager {
  private currentProfile: DeviceProfile;
  private listeners: ((profile: DeviceProfile) => void)[] = [];

  constructor() {
    this.currentProfile = this.detectHardwareProfile();
  }

  /**
   * Detects real device capabilities or sensible platform estimates
   */
  private detectHardwareProfile(): DeviceProfile {
    // 1. Detect RAM (navigator.deviceMemory in GB if supported by browser)
    let ramGB = 4; // fallback safe middle tier
    if (typeof navigator !== 'undefined' && 'deviceMemory' in navigator) {
      ramGB = (navigator as any).deviceMemory || 4;
    }

    // 2. Detect CPU cores
    let cpuCores = 4;
    if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) {
      cpuCores = navigator.hardwareConcurrency;
    }

    // 3. Detect WebGL / Hardware Acceleration
    let hardwareAcceleration = false;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      hardwareAcceleration = Boolean(gl);
    } catch {
      hardwareAcceleration = false;
    }

    // Determine initial tier based on RAM and CPU
    let tier: DeviceTier = 'tier2_mid';
    let tierName = 'الفئة الثانية: هاتف متوسط (4-6 GB)';

    if (ramGB <= 3 || cpuCores <= 2) {
      tier = 'tier1_low';
      tierName = 'الفئة الأولى: هاتف خفيف/اقتصادي (2-3 GB)';
    } else if (ramGB >= 8 && cpuCores >= 8) {
      tier = 'tier3_high';
      tierName = 'الفئة الثالثة: هاتف رائد/أداء عالي (8+ GB)';
    }

    const savedMode = (typeof localStorage !== 'undefined' && localStorage.getItem('smt_perf_mode') as PerformanceMode) || 'balanced';

    return this.buildProfile(tier, tierName, ramGB, cpuCores, hardwareAcceleration, savedMode);
  }

  private buildProfile(
    tier: DeviceTier,
    tierName: string,
    ramGB: number,
    cpuCores: number,
    hardwareAcceleration: boolean,
    performanceMode: PerformanceMode
  ): DeviceProfile {
    let maxBatchPages = 5;
    let maxImageDimension = 1600;
    let allowHeavyLocalAI = false;
    let ocrDownscaleFactor = 1.0;

    if (tier === 'tier1_low' || performanceMode === 'power_saver') {
      maxBatchPages = 2;
      maxImageDimension = 1024;
      allowHeavyLocalAI = false;
      ocrDownscaleFactor = 0.65;
    } else if (tier === 'tier3_high' && performanceMode === 'high_performance') {
      maxBatchPages = 15;
      maxImageDimension = 2560;
      allowHeavyLocalAI = true;
      ocrDownscaleFactor = 1.0;
    } else {
      // Balanced
      maxBatchPages = 6;
      maxImageDimension = 1800;
      allowHeavyLocalAI = tier === 'tier3_high';
      ocrDownscaleFactor = 0.85;
    }

    return {
      tier,
      tierName,
      ramGB,
      cpuCores,
      hardwareAcceleration,
      performanceMode,
      maxBatchPages,
      maxImageDimension,
      allowHeavyLocalAI,
      ocrDownscaleFactor,
    };
  }

  public getProfile(): DeviceProfile {
    return this.currentProfile;
  }

  public setTier(tier: DeviceTier) {
    let tierName = 'الفئة الثانية: هاتف متوسط (4-6 GB)';
    let ram = 4;
    if (tier === 'tier1_low') {
      tierName = 'الفئة الأولى: هاتف خفيف/اقتصادي (2-3 GB)';
      ram = 2;
    } else if (tier === 'tier3_high') {
      tierName = 'الفئة الثالثة: هاتف رائد/أداء عالي (8+ GB)';
      ram = 8;
    }

    this.currentProfile = this.buildProfile(
      tier,
      tierName,
      ram,
      this.currentProfile.cpuCores,
      this.currentProfile.hardwareAcceleration,
      this.currentProfile.performanceMode
    );
    this.notify();
  }

  public setPerformanceMode(mode: PerformanceMode) {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_perf_mode', mode);
    }
    this.currentProfile = this.buildProfile(
      this.currentProfile.tier,
      this.currentProfile.tierName,
      this.currentProfile.ramGB,
      this.currentProfile.cpuCores,
      this.currentProfile.hardwareAcceleration,
      mode
    );
    this.notify();
  }

  public subscribe(listener: (profile: DeviceProfile) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn(this.currentProfile));
  }

  /**
   * Check if client memory usage is critical
   */
  public isMemoryConstrained(): boolean {
    if (typeof window !== 'undefined' && (performance as any)?.memory) {
      const memory = (performance as any).memory;
      const usedRatio = memory.usedJSHeapSize / memory.jsHeapSizeLimit;
      return usedRatio > 0.82;
    }
    return false;
  }
}

export const deviceCapabilityManager = new DeviceCapabilityManager();
