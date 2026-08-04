import { LanguageCode } from '../models/song.model';

export interface ITranslationService {
  translate(text: string, target: LanguageCode): Promise<string | null>;
  translateLines(lines: string[], target: LanguageCode): Promise<(string | null)[]>;
}
