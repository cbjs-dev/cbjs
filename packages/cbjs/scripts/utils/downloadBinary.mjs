import fs from 'node:fs';
import https from 'node:https';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { entries } from 'tar';

/**
 * Build the npm registry tarball URL for a given native package.
 *
 * @param packageName {string}
 * @param packageVersion {string}
 * @returns {string}
 */
export function buildBinaryUrl(packageName, packageVersion) {
  return `https://registry.npmjs.org/@couchbase/${packageName}/-/${packageName}-${packageVersion}.tgz`;
}

/**
 *
 * @param packageName {string}
 * @param packageVersion {string}
 * @param binarySourcePath {string}
 * @param binaryDestinationPaths {string[]}
 * @returns {Promise<void>}
 */
export async function downloadBinary(
  packageName,
  packageVersion,
  binarySourcePath,
  binaryDestinationPaths
) {
  const url = buildBinaryUrl(packageName, packageVersion);

  console.info('Downloading Couchbase binary', url);

  const [binaryDestinationPath, ...copyToPaths] = binaryDestinationPaths;

  const response = await new Promise((resolve, reject) => {
    https.get(url, resolve).on('error', reject);
  });

  try {
    if (response.statusCode !== 200) {
      throw new Error(
        `Failed to download Couchbase binary ${packageName}@${packageVersion} ` +
          `(HTTP ${response.statusCode}). This platform/arch combination may not ` +
          `be published on npm. URL: ${url}`
      );
    }

    let isBinaryWritten = false;

    // The response is an async iterable of chunks, gunzipped by `entries`.
    // Only the binary's body is read: every other entry is skipped unread.
    for await (const entry of entries(response)) {
      if (entry.type === 'File' && entry.path === binarySourcePath) {
        await pipeline(
          Readable.fromWeb(entry.body),
          fs.createWriteStream(binaryDestinationPath)
        );
        isBinaryWritten = true;
        break;
      }
    }

    if (!isBinaryWritten) {
      throw new Error(
        `Couchbase binary ${binarySourcePath} was not found in ` +
          `${packageName}@${packageVersion}.`
      );
    }
  } finally {
    // Leaving the loop early stops reading: close the connection rather than
    // let it hold the process open until the server gives up.
    response.destroy();
  }

  copyToPaths.forEach((path) => {
    fs.copyFileSync(binaryDestinationPath, path);
  });
}
