import { Injectable, inject } from '@angular/core';
import { IMetadataService } from '../../interfaces/metadata-service.interface';
import { IMetadataExtractor, MetadataResult } from '../../interfaces/metadata-extractor.interface';
import { METADATA_EXTRACTOR } from '../../interfaces/tokens';

@Injectable()
export class MetadataService implements IMetadataService {
  private extractors = inject<IMetadataExtractor[]>(METADATA_EXTRACTOR);

  async extractMetadata(file: File): Promise<MetadataResult> {
    const result: MetadataResult = {};
    for (const extractor of this.extractors) {
      if (extractor.canHandle(file)) {
        try {
          const partial = await extractor.extract(file);
          Object.assign(result, partial);
        } catch {
          // continue with next extractor
        }
      }
    }
    return result;
  }
}
