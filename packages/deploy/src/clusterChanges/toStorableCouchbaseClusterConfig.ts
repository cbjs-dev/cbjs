/*
 * Copyright (c) 2023-Present Jonathan MASSUCHETTI <jonathan.massuchetti@dappit.fr>.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import type { ISearchIndex } from '@cbjsdev/cbjs';

import { resolveSearchIndexDefinition } from './searchIndexDefinitions.js';
import type {
  CouchbaseClusterBucketConfig,
  CouchbaseClusterCurrentConfig,
  CouchbaseClusterScopeConfig,
  CouchbaseClusterStorableConfig,
} from './types.js';

type CurrentBucketConfig = CouchbaseClusterCurrentConfig['keyspaces'][string];
type CurrentScopeConfig = CurrentBucketConfig['scopes'][string];

/**
 * Return the configuration in a form you can store as JSON, to pass it back later as the current
 * configuration of {@link getCouchbaseClusterChanges}.
 *
 * A Search index is declared as a function, and JSON drops functions : a configuration stored as is
 * comes back without its Search indexes, so every Search index would be reported as new on every
 * deployment, and an index removed from the configuration would never be dropped.
 * Each function is replaced by the definition it returns for the bucket and scope it is declared in.
 *
 * @example
 * const changes = getCouchbaseClusterChanges(storedConfig, clusterConfig);
 * await applyCouchbaseClusterChanges(cluster, apiConfig, changes);
 * await collection.upsert('cluster_config', toStorableCouchbaseClusterConfig(clusterConfig));
 */
export function toStorableCouchbaseClusterConfig(
  config: CouchbaseClusterCurrentConfig
): CouchbaseClusterStorableConfig;
export function toStorableCouchbaseClusterConfig(
  config: Partial<CouchbaseClusterCurrentConfig>
): Partial<CouchbaseClusterStorableConfig>;
export function toStorableCouchbaseClusterConfig(
  config: Partial<CouchbaseClusterCurrentConfig>
): Partial<CouchbaseClusterStorableConfig> {
  const { keyspaces, ...rest } = config;

  if (!keyspaces) return rest;

  return {
    ...rest,
    keyspaces: Object.fromEntries(
      Object.entries(keyspaces).map(([bucketName, bucket]) => [
        bucketName,
        toStorableBucket(bucketName, bucket),
      ])
    ),
  };
}

function toStorableBucket(
  bucketName: string,
  bucket: CurrentBucketConfig
): CouchbaseClusterBucketConfig<ISearchIndex> {
  return {
    ...bucket,
    scopes: Object.fromEntries(
      Object.entries(bucket.scopes).map(([scopeName, scope]) => [
        scopeName,
        toStorableScope(bucketName, scopeName, scope),
      ])
    ),
  };
}

function toStorableScope(
  bucketName: string,
  scopeName: string,
  scope: CurrentScopeConfig
): CouchbaseClusterScopeConfig<ISearchIndex> {
  const { searchIndexes, ...rest } = scope;

  if (!searchIndexes) return rest;

  return {
    ...rest,
    searchIndexes: Object.fromEntries(
      Object.entries(searchIndexes).map(([name, searchIndex]) => [
        name,
        resolveSearchIndexDefinition(searchIndex, bucketName, scopeName),
      ])
    ),
  };
}
