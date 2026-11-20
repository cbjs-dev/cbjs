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
import { describe, it } from 'vitest';

import { toStorableCouchbaseClusterConfig } from './toStorableCouchbaseClusterConfig.js';
import { CouchbaseClusterConfig, CouchbaseClusterSearchIndexConfig } from './types.js';

describe('toStorableCouchbaseClusterConfig', () => {
  const searchIndex: CouchbaseClusterSearchIndexConfig = ({ sourceName, scopeName }) => ({
    name: `${scopeName}-search`,
    type: 'fulltext-alias',
    sourceType: 'gocbcore',
    sourceName,
    params: {
      doc_config: { mode: 'scope.collection.type_field', type_field: 'type' },
      targets: {},
    },
  });

  const config: CouchbaseClusterConfig = {
    users: [{ username: 'user1', roles: [] }],
    keyspaces: {
      bucket1: {
        ramQuotaMB: 100,
        scopes: {
          scope1: {
            searchIndexes: { search1: searchIndex },
            collections: { collection1: { maxExpiry: 60 } },
          },
          scope2: {
            collections: { collection1: {} },
          },
        },
      },
      bucket2: {
        ramQuotaMB: 100,
        scopes: {
          scope1: {
            searchIndexes: { search1: searchIndex },
            collections: {},
          },
        },
      },
    },
  };

  it('should replace each search index by its definition for its own bucket and scope', ({
    expect,
  }) => {
    const storable = toStorableCouchbaseClusterConfig(config);

    expect(storable.keyspaces.bucket1.scopes.scope1.searchIndexes).toEqual({
      search1: {
        name: 'scope1-search',
        type: 'fulltext-alias',
        sourceType: 'gocbcore',
        sourceName: 'bucket1',
        params: {
          doc_config: { mode: 'scope.collection.type_field', type_field: 'type' },
          targets: {},
        },
      },
    });
    expect(
      storable.keyspaces.bucket2.scopes.scope1.searchIndexes?.search1.sourceName
    ).toBe('bucket2');
  });

  it('should leave the rest of the config untouched', ({ expect }) => {
    const storable = toStorableCouchbaseClusterConfig(config);

    expect(storable.users).toEqual(config.users);
    expect(storable.keyspaces.bucket1.ramQuotaMB).toBe(100);
    expect(storable.keyspaces.bucket1.scopes.scope1.collections).toEqual({
      collection1: { maxExpiry: 60 },
    });
    expect(storable.keyspaces.bucket1.scopes.scope2).toEqual({
      collections: { collection1: {} },
    });
  });

  it('should survive a JSON round trip', ({ expect }) => {
    const storable = toStorableCouchbaseClusterConfig(config);

    expect(JSON.parse(JSON.stringify(storable))).toEqual(storable);
  });

  it('should accept a partial config', ({ expect }) => {
    expect(toStorableCouchbaseClusterConfig({ users: [] })).toEqual({ users: [] });
  });
});
