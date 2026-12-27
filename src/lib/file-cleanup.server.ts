export async function removeObjectsBeforeMetadata<T>(
  files: T[],
  removeObject: (file: T) => Promise<unknown>,
  removeMetadata: () => Promise<unknown>,
): Promise<void> {
  for (const file of files) await removeObject(file);
  if (files.length) await removeMetadata();
}

export async function cleanupUploadedObjectAfterMetadataFailure(
  removeObject: () => Promise<unknown>,
  metadataError: unknown,
): Promise<never> {
  try {
    await removeObject();
  } catch (cleanupError) {
    throw new AggregateError(
      [metadataError, cleanupError],
      "File metadata insertion failed and the uploaded object could not be removed.",
    );
  }
  throw metadataError;
}
