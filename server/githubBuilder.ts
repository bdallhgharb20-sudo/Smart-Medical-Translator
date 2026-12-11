import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { sanitizeSecretFromText } from './aiVault';

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  slug: string;
}

export function validateGitHubRepoSlug(rawRepo: unknown): ParsedGitHubRepo | null {
  if (typeof rawRepo !== 'string') return null;
  const clean = rawRepo
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');

  if (!/^[A-Za-z0-9_.-]{1,60}\/[A-Za-z0-9_.-]{1,100}$/.test(clean)) {
    return null;
  }
  const [owner, repo] = clean.split('/');
  if (!owner || !repo || owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    return null;
  }
  return { owner, repo, slug: `${owner}/${repo}` };
}

export function validateBranchName(rawBranch: unknown): string | null {
  const b = typeof rawBranch === 'string' && rawBranch.trim() ? rawBranch.trim() : 'main';
  if (!/^[A-Za-z0-9._-]{1,60}$/.test(b) || b.includes('..') || b.startsWith('-')) {
    return null;
  }
  return b;
}

export function shouldExcludeFromGitPush(relPosixPath: string, includeLargeOfflineModels = false): boolean {
  const norm = relPosixPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm) return false;
  const lower = norm.toLowerCase();

  // Never push local runtime / secret / build output folders or binaries
  const blockedPrefixes = [
    'node_modules/',
    'dist/',
    'dev-dist/',
    'build/',
    'coverage/',
    'app/',
    '.git/',
    '.aistudio/',
    'tmp/',
    'android/.gradle/',
    'android/app/build/',
    'android/app/src/main/assets/www/',
    'android/app/src/main/assets/tessdata/'
  ];
  if (blockedPrefixes.some((p) => lower === p.slice(0, -1) || lower.startsWith(p))) {
    return true;
  }

  const base = path.posix.basename(lower);
  if (base === '.ds_store' || base === 'local.properties') return true;
  if ((base.startsWith('.env') && base !== '.env.example') || base.endsWith('.log')) return true;
  if (base.endsWith('.jks') || base.endsWith('.keystore') || base.endsWith('.apk') || base.endsWith('.idsig')) {
    return true;
  }
  if (base.endsWith('.zip') && (lower.startsWith('public/') || !lower.includes('/'))) return true;
  if (lower === 'eng.traineddata') return true;
  if (!lower.includes('/') && lower.endsWith('.jpg')) return true;
  if (lower === 'public/smartmedicaltranslator.html' || lower === 'public/standalone.html') return true;

  if (!includeLargeOfflineModels && lower.startsWith('public/models/') && lower.endsWith('.bin')) {
    return true;
  }

  if (
    lower.startsWith('public/tesseract/') &&
    lower !== 'public/tesseract/worker.min.js' &&
    lower !== 'public/tesseract/tesseract-core-lstm.wasm.js'
  ) {
    return true;
  }

  return false;
}

function copyProjectTreeForGitStage(
  srcDir: string,
  destDir: string,
  relBase = '',
  includeLargeOfflineModels = false
): number {
  let fileCount = 0;
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (shouldExcludeFromGitPush(relPath, includeLargeOfflineModels)) continue;

    const srcFull = path.join(srcDir, entry.name);
    const destFull = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      fs.mkdirSync(destFull, { recursive: true });
      fileCount += copyProjectTreeForGitStage(srcFull, destFull, relPath, includeLargeOfflineModels);
    } else if (entry.isFile()) {
      // GitHub rejects single files > 100MB; keep safeguard at 95MB
      const stat = fs.statSync(srcFull);
      if (stat.size > 95 * 1024 * 1024) continue;
      fs.mkdirSync(path.dirname(destFull), { recursive: true });
      fs.copyFileSync(srcFull, destFull);
      fileCount++;
    }
  }
  return fileCount;
}

function githubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'SmartMedicalTranslator-CloudBuilder',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

async function ensureGitHubRepoExists(params: {
  owner: string;
  repo: string;
  githubToken: string;
  createRepoIfMissing: boolean;
  isPrivate: boolean;
}): Promise<{ ok: boolean; created: boolean; defaultBranch?: string; error?: string }> {
  const headers = githubHeaders(params.githubToken);

  const repoRes = await fetch(`https://api.github.com/repos/${params.owner}/${params.repo}`, { headers });
  if (repoRes.ok) {
    const data: any = await repoRes.json();
    return { ok: true, created: false, defaultBranch: data.default_branch || 'main' };
  }

  if (repoRes.status === 401 || repoRes.status === 403) {
    return {
      ok: false,
      created: false,
      error: 'رمز GitHub Token غير صالح أو يفتقر لصلاحية repo / workflow.'
    };
  }

  if (repoRes.status !== 404) {
    return {
      ok: false,
      created: false,
      error: `تعذر الوصول للمستودع على GitHub (HTTP ${repoRes.status}).`
    };
  }

  if (!params.createRepoIfMissing) {
    return {
      ok: false,
      created: false,
      error: `المستودع ${params.owner}/${params.repo} غير موجود. فعّل خيار إنشائه تلقائياً أو أنشئه في GitHub أولاً.`
    };
  }

  const userRes = await fetch('https://api.github.com/user', { headers });
  if (!userRes.ok) {
    return {
      ok: false,
      created: false,
      error: 'تعذر التحقق من حساب GitHub المرتبط بالرمز.'
    };
  }
  const userJson: any = await userRes.json();
  const authedLogin = String(userJson?.login || '');

  const isPersonalRepo = authedLogin.toLowerCase() === params.owner.toLowerCase();
  const createUrl = isPersonalRepo
    ? 'https://api.github.com/user/repos'
    : `https://api.github.com/orgs/${params.owner}/repos`;

  const createRes = await fetch(createUrl, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: params.repo,
      description: 'Smart Medical Translator — Offline Medical Translation, OCR & Android APK Build',
      private: Boolean(params.isPrivate),
      auto_init: false
    })
  });

  if (!createRes.ok) {
    const errBody = await createRes.text().catch(() => '');
    return {
      ok: false,
      created: false,
      error: `تعذر إنشاء المستودع تلقائياً (${createRes.status}): ${sanitizeSecretFromText(errBody.slice(0, 140), [params.githubToken])}`
    };
  }

  return { ok: true, created: true, defaultBranch: 'main' };
}

export async function pushProjectToGitHubAndTriggerBuild(params: {
  ownerRepo: string;
  branch?: string;
  githubToken: string;
  createRepoIfMissing?: boolean;
  isPrivate?: boolean;
  forcePush?: boolean;
  includeLargeOfflineModels?: boolean;
}): Promise<{
  success: boolean;
  repo?: string;
  branch?: string;
  repoCreated?: boolean;
  filesPushed?: number;
  workflowDispatched?: boolean;
  repoUrl?: string;
  actionsUrl?: string;
  message?: string;
  error?: string;
}> {
  const parsed = validateGitHubRepoSlug(params.ownerRepo);
  if (!parsed) {
    return { success: false, error: 'صيغة المستودع غير صالحة. استخدم الصيغة: owner/repo' };
  }

  const branch = validateBranchName(params.branch);
  if (!branch) {
    return { success: false, error: 'اسم الفرع (Branch) غير صالح.' };
  }

  const token = (params.githubToken || '').trim();
  if (!token || token.length < 16 || /\s/.test(token)) {
    return { success: false, error: 'يرجى إدخال رمز وصول GitHub (Personal Access Token) صالح بصلاحيتي repo و workflow.' };
  }

  const workflowPath = path.resolve('.github/workflows/build_android.yml');
  if (!fs.existsSync(workflowPath)) {
    return { success: false, error: 'ملف سير العمل .github/workflows/build_android.yml غير موجود في المشروع.' };
  }

  const repoCheck = await ensureGitHubRepoExists({
    owner: parsed.owner,
    repo: parsed.repo,
    githubToken: token,
    createRepoIfMissing: params.createRepoIfMissing !== false,
    isPrivate: Boolean(params.isPrivate)
  });

  if (!repoCheck.ok) {
    return { success: false, error: repoCheck.error };
  }

  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smt-gh-push-'));
  try {
    const rootDir = process.cwd();
    const filesPushed = copyProjectTreeForGitStage(
      rootDir,
      stageDir,
      '',
      Boolean(params.includeLargeOfflineModels)
    );

    const runGit = (args: string[]) =>
      execFileSync('git', args, {
        cwd: stageDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 120_000,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0'
        }
      }).toString('utf8');

    runGit(['init', '-b', branch]);
    runGit(['config', 'user.name', 'Smart Medical Translator Builder']);
    runGit(['config', 'user.email', 'builder@smartmedicaltranslator.local']);
    runGit(['add', '-A']);
    runGit([
      'commit',
      '-m',
      'Build & release Smart Medical Translator Android APK (build_android.yml)'
    ]);

    const remoteUrl = `https://github.com/${parsed.slug}.git`;
    const basicCred = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64');
    const pushArgs = [
      '-c',
      `http.https://github.com/.extraheader=AUTHORIZATION: basic ${basicCred}`,
      'push',
      ...(params.forcePush !== false ? ['--force'] : []),
      remoteUrl,
      `HEAD:refs/heads/${branch}`
    ];
    runGit(pushArgs);

    // Explicitly try dispatching build_android.yml if push trigger is delayed or branch differs
    let workflowDispatched = false;
    try {
      const dispatchRes = await fetch(
        `https://api.github.com/repos/${parsed.slug}/actions/workflows/build_android.yml/dispatches`,
        {
          method: 'POST',
          headers: { ...githubHeaders(token), 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: branch })
        }
      );
      workflowDispatched = dispatchRes.status === 204 || dispatchRes.ok;
    } catch {
      workflowDispatched = false;
    }

    return {
      success: true,
      repo: parsed.slug,
      branch,
      repoCreated: repoCheck.created,
      filesPushed,
      workflowDispatched,
      repoUrl: `https://github.com/${parsed.slug}`,
      actionsUrl: `https://github.com/${parsed.slug}/actions/workflows/build_android.yml`,
      message: `تم رفع ${filesPushed} ملف مع build_android.yml إلى ${parsed.slug} (${branch}) وبدء تجميع APK في السحابة.`
    };
  } catch (err: any) {
    const rawMsg = String(err?.stderr || err?.message || err);
    const safeMsg = sanitizeSecretFromText(rawMsg, [token]);
    return {
      success: false,
      error: `فشل رفع المشروع إلى GitHub: ${safeMsg.slice(0, 220)}`
    };
  } finally {
    try {
      fs.rmSync(stageDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failures
    }
  }
}

export type CloudPipelineStepState = 'pending' | 'in_progress' | 'completed' | 'failed';

export async function fetchCloudWorkflowBuildStatus(params: {
  ownerRepo: string;
  githubToken?: string;
}): Promise<{
  success: boolean;
  repo?: string;
  workflowPresent?: boolean;
  runId?: number;
  runStatus?: string;
  runConclusion?: string | null;
  runHtmlUrl?: string;
  releaseHtmlUrl?: string;
  apkDownloadUrl?: string | null;
  apkFileName?: string | null;
  apkSizeMB?: string | null;
  gofileUrl?: string | null;
  artifactName?: string | null;
  steps?: {
    pushAndWorkflow: CloudPipelineStepState;
    cloudSdkAndGradle: CloudPipelineStepState;
    buildAndSignApk: CloudPipelineStepState;
    apkReady: CloudPipelineStepState;
  };
  rawStepSummary?: Array<{ name: string; status: string; conclusion: string | null }>;
  error?: string;
}> {
  const parsed = validateGitHubRepoSlug(params.ownerRepo);
  if (!parsed) {
    return { success: false, error: 'صيغة المستودع غير صالحة. استخدم الصيغة: owner/repo' };
  }

  const token = (params.githubToken || '').trim() || undefined;
  const headers = githubHeaders(token);

  try {
    // 1. Check if build_android.yml exists in the repository
    const wfFileRes = await fetch(
      `https://api.github.com/repos/${parsed.slug}/contents/.github/workflows/build_android.yml`,
      { headers }
    );
    const workflowPresent = wfFileRes.ok;

    // 2. Check latest workflow run for build_android.yml
    const runsRes = await fetch(
      `https://api.github.com/repos/${parsed.slug}/actions/workflows/build_android.yml/runs?per_page=1`,
      { headers }
    );

    if (runsRes.status === 404 && !workflowPresent) {
      return {
        success: true,
        repo: parsed.slug,
        workflowPresent: false,
        steps: {
          pushAndWorkflow: 'pending',
          cloudSdkAndGradle: 'pending',
          buildAndSignApk: 'pending',
          apkReady: 'pending'
        }
      };
    }

    const runsData: any = runsRes.ok ? await runsRes.json() : { workflow_runs: [] };
    const latestRun = Array.isArray(runsData?.workflow_runs) ? runsData.workflow_runs[0] : null;

    let rawStepSummary: Array<{ name: string; status: string; conclusion: string | null }> = [];
    if (latestRun?.id) {
      const jobsRes = await fetch(
        `https://api.github.com/repos/${parsed.slug}/actions/runs/${latestRun.id}/jobs`,
        { headers }
      );
      if (jobsRes.ok) {
        const jobsJson: any = await jobsRes.json();
        const firstJob = Array.isArray(jobsJson?.jobs) ? jobsJson.jobs[0] : null;
        if (Array.isArray(firstJob?.steps)) {
          rawStepSummary = firstJob.steps.map((s: any) => ({
            name: String(s.name || ''),
            status: String(s.status || 'queued'),
            conclusion: s.conclusion || null
          }));
        }
      }
    }

    // 3. Check latest GitHub Release & .apk asset
    let releaseHtmlUrl: string | undefined;
    let apkDownloadUrl: string | null = null;
    let apkFileName: string | null = null;
    let apkSizeMB: string | null = null;
    let gofileUrl: string | null = null;

    const releaseRes = await fetch(`https://api.github.com/repos/${parsed.slug}/releases/latest`, {
      headers
    });
    if (releaseRes.ok) {
      const rel: any = await releaseRes.json();
      releaseHtmlUrl = rel.html_url || undefined;
      const assets: any[] = Array.isArray(rel.assets) ? rel.assets : [];
      const apk = assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'));
      if (apk) {
        apkDownloadUrl = apk.browser_download_url || null;
        apkFileName = apk.name || null;
        apkSizeMB = (Number(apk.size || 0) / (1024 * 1024)).toFixed(1);
      }
      const bodyStr = String(rel.body || '');
      const gfMatch = bodyStr.match(/https:\/\/gofile\.io\/d\/[A-Za-z0-9]+/i);
      if (gfMatch) gofileUrl = gfMatch[0];
    }

    // Derive clean 4-stage states
    const stepStateFor = (patterns: RegExp[]): CloudPipelineStepState => {
      const matched = rawStepSummary.filter((s) => patterns.some((p) => p.test(s.name)));
      if (matched.length === 0) {
        if (latestRun?.status === 'queued') return 'pending';
        if (latestRun?.conclusion === 'failure') return 'failed';
        return latestRun ? 'in_progress' : 'pending';
      }
      if (matched.some((s) => s.conclusion === 'failure' || s.conclusion === 'cancelled')) return 'failed';
      if (matched.every((s) => s.conclusion === 'skipped')) {
        return latestRun?.conclusion === 'failure' ? 'failed' : 'pending';
      }
      if (matched.every((s) => s.status === 'completed' && (s.conclusion === 'success' || s.conclusion === 'skipped'))) {
        return 'completed';
      }
      if (matched.some((s) => s.status === 'in_progress')) return 'in_progress';
      return 'pending';
    };

    const pushAndWorkflow: CloudPipelineStepState = workflowPresent || Boolean(latestRun) ? 'completed' : 'pending';
    const cloudSdkAndGradle = latestRun
      ? stepStateFor([/^Setup JDK/i, /^Setup Android SDK/i, /^Install Android SDK/i, /^Setup Gradle/i])
      : 'pending';
    const buildAndSignApk = latestRun
      ? stepStateFor([/Setup Release Keystore/i, /Build & Sign Release APK/i, /Verify Signed APK Signature/i])
      : 'pending';
    const apkReady: CloudPipelineStepState =
      apkDownloadUrl || (latestRun?.status === 'completed' && latestRun?.conclusion === 'success')
        ? 'completed'
        : latestRun?.conclusion === 'failure'
          ? 'failed'
          : buildAndSignApk === 'completed'
            ? 'in_progress'
            : 'pending';

    return {
      success: true,
      repo: parsed.slug,
      workflowPresent,
      runId: latestRun?.id,
      runStatus: latestRun?.status || (workflowPresent ? 'ready' : 'not_pushed'),
      runConclusion: latestRun?.conclusion || null,
      runHtmlUrl: latestRun?.html_url || `https://github.com/${parsed.slug}/actions`,
      releaseHtmlUrl,
      apkDownloadUrl,
      apkFileName,
      apkSizeMB,
      gofileUrl,
      steps: {
        pushAndWorkflow,
        cloudSdkAndGradle,
        buildAndSignApk,
        apkReady
      },
      rawStepSummary
    };
  } catch (err: any) {
    return {
      success: false,
      error: `تعذر الاستعلام عن حالة البناء في GitHub: ${sanitizeSecretFromText(String(err?.message || ''), token ? [token] : [])}`
    };
  }
}
