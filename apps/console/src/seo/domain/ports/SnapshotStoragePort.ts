import type { RawPageSnapshotPayload } from '@yesode/seo-core';

export interface StoredSnapshotRef {
  uri: string;
  key: string;
  compressedBytes: number;
  sha256: string;
}

export interface SnapshotStoragePort {
  putSnapshot(
    propertyId: number,
    crawlRunId: number,
    payload: RawPageSnapshotPayload,
  ): Promise<StoredSnapshotRef>;
  getSnapshotJson(uri: string): Promise<string | null>;
  deleteExpiredBefore(propertyId: number, cutoffIso: string): Promise<number>;
}
