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

import type { CouchbaseClusterSearchIndexConfig } from './types.js';

/**
 * The definition of a Search index, for the bucket and scope it is declared in.
 * A definition that is already resolved, such as one read from a stored configuration, is returned as is.
 */
export function resolveSearchIndexDefinition(
  searchIndex: CouchbaseClusterSearchIndexConfig | ISearchIndex,
  bucketName: string,
  scopeName: string
): ISearchIndex {
  if (typeof searchIndex !== 'function') return searchIndex;

  return searchIndex({ sourceName: bucketName, bucketName, scopeName });
}

/**
 * Whether two Search index definitions are the same once stored as JSON.
 *
 * The order of the keys and the properties set to `undefined` are not compared, since a JSON
 * round trip does not keep them. Neither are `uuid` and `sourceUUID` : the server assigns them,
 * and changes the `uuid` on every update of the index.
 */
export function areSameSearchIndexDefinitions(a: ISearchIndex, b: ISearchIndex): boolean {
  return toComparableJson(a) === toComparableJson(b);
}

function toComparableJson(definition: ISearchIndex): string {
  const { uuid: _uuid, sourceUUID: _sourceUUID, ...comparable } = definition;

  return JSON.stringify(comparable, (_key, value: unknown) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;

    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    );
  });
}
