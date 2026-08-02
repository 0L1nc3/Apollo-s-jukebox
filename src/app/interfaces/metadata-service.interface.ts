import { MetadataResult } from './metadata-extractor.interface';

export interface IMetadataService {
  extractMetadata(file: File): Promise<MetadataResult>;
}
