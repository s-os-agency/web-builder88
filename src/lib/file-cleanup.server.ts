export async function removeObjectsBeforeMetadata<T>(
  files: T[],
  removeObject: (file: T) => Promise<unknown>,
  removeMetadata: () => Promise<unknown>,
): Promise<void> {
  for (const file of files) await removeObject(file);
  if (files.length) await removeMetadata();
}
