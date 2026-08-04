import { LanguageCode } from '../models/song.model';

export interface ITranslationProvider {
  translate(text: string, target: LanguageCode): Promise<string | null>;
}
