export interface MetadataResult {
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  genre?: string;
  duration?: number;
  coverUrl?: string;
  coverData?: ArrayBuffer;
  coverFormat?: string;
}

export interface IMetadataExtractor {
  canHandle(file: File): boolean;
  extract(file: File): Promise<MetadataResult>;
}
