/**
 * TranslationEngine - Re-exports and aliases from LocalTranslationEngine
 * Ensures 100% backward compatibility for all existing screen imports
 */

export {
  LocalTranslationEngineImpl,
  LocalTranslationEngineImpl as TranslationEngineImpl,
  localTranslationEngine,
  localTranslationEngine as translationEngine,
  TranslationError,
  UnsupportedLanguageError,
  MissingModelError
} from './LocalTranslationEngine';

export type {
  LocalTranslationEngine,
  LocalTranslationEngine as TranslationEngine,
  ModelMetadata,
  LocalTranslationOptions,
  TranslationErrorCode
} from './LocalTranslationEngine';
