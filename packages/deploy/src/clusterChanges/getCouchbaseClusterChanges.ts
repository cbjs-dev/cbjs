import { UpdateBucketSettings } from '@cbjsdev/cbjs';
import { invariant } from '@cbjsdev/shared';

import { normalizeWhereClause } from './areSameIndexDefinitions.js';
import { areSameIndexKeys } from './areSameIndexKeys.js';
import { areSameIndexOptions } from './areSameIndexOptions.js';
import {
  areSameSearchIndexDefinitions,
  resolveSearchIndexDefinition,
} from './searchIndexDefinitions.js';
import {
  CouchbaseClusterBucketConfig,
  CouchbaseClusterChange,
  CouchbaseClusterChangeCreateBucket,
  CouchbaseClusterChangeCreateCollection,
  CouchbaseClusterChangeCreateIndex,
  CouchbaseClusterChangeCreateScope,
  CouchbaseClusterChangeCreateSearchIndex,
  CouchbaseClusterChangeCreateUser,
  CouchbaseClusterChangeDropCollection,
  CouchbaseClusterChangeDropIndex,
  CouchbaseClusterChangeDropScope,
  CouchbaseClusterChangeDropSearchIndex,
  CouchbaseClusterChangeDropUser,
  CouchbaseClusterChangeRecreateBucket,
  CouchbaseClusterChangeRecreateIndex,
  CouchbaseClusterChangeRecreateUser,
  CouchbaseClusterChangeUpdateBucket,
  CouchbaseClusterChangeUpdateCollection,
  CouchbaseClusterChangeUpdateIndex,
  CouchbaseClusterChangeUpdateSearchIndex,
  CouchbaseClusterChangeUpdateUser,
  CouchbaseClusterChangeUpdateUserPassword,
  CouchbaseClusterCollectionIndexConfig,
  CouchbaseClusterConfig,
  CouchbaseClusterCurrentConfig,
} from './types.js';

/**
 * Scopes required for Couchbase to operate. They are reported by the server, cannot be
 * dropped, and are usually absent from a user config, so they are never considered obsolete.
 */
const systemScopes = ['_system', '_default'];

/**
 * Return the keyspace changes (buckets, scopes, collections, indexes) required
 * to meet the nextConfig, given the currentConfig.
 */
export function getCouchbaseKeyspaceChanges(
  currentConfig: Partial<CouchbaseClusterCurrentConfig>,
  nextConfig: Partial<CouchbaseClusterConfig>
): CouchbaseClusterChange[] {
  const changes: CouchbaseClusterChange[] = [];

  const currentKeyspaceConfig = currentConfig.keyspaces ?? {};
  const nextKeyspaceConfig = nextConfig.keyspaces ?? {};

  const obsoleteBuckets = getObsoleteBuckets(currentKeyspaceConfig, nextKeyspaceConfig);
  const newBuckets = getNewBuckets(currentKeyspaceConfig, nextKeyspaceConfig);
  const updatedBuckets = getUpdatedBuckets(currentKeyspaceConfig, nextKeyspaceConfig);

  changes.push(...obsoleteBuckets, ...newBuckets, ...updatedBuckets);

  Object.entries(nextKeyspaceConfig).forEach(([requestedBucketName, requestedBucket]) => {
    const obsoleteScopes = getObsoleteScopes(
      currentKeyspaceConfig,
      nextKeyspaceConfig,
      requestedBucketName
    );

    const newScopes = getNewScopes(
      currentKeyspaceConfig,
      nextKeyspaceConfig,
      requestedBucketName
    );

    changes.push(...obsoleteScopes, ...newScopes);

    Object.entries(requestedBucket.scopes).forEach(
      ([requestedScopeName, requestedScope]) => {
        const obsoleteCollections = getObsoleteCollections(
          currentKeyspaceConfig,
          nextKeyspaceConfig,
          requestedBucketName,
          requestedScopeName
        );
        const newCollections = getNewCollections(
          currentKeyspaceConfig,
          nextKeyspaceConfig,
          requestedBucketName,
          requestedScopeName
        );
        const updatedCollections = getUpdatedCollections(
          currentKeyspaceConfig,
          nextKeyspaceConfig,
          requestedBucketName,
          requestedScopeName
        );

        changes.push(...obsoleteCollections, ...newCollections, ...updatedCollections);

        const obsoleteSearchIndexes = getObsoleteSearchIndexes(
          currentKeyspaceConfig,
          nextKeyspaceConfig,
          requestedBucketName,
          requestedScopeName
        );
        const newSearchIndexes = getNewSearchIndexes(
          currentKeyspaceConfig,
          nextKeyspaceConfig,
          requestedBucketName,
          requestedScopeName
        );
        const updatedSearchIndexes = getUpdatedSearchIndexes(
          currentKeyspaceConfig,
          nextKeyspaceConfig,
          requestedBucketName,
          requestedScopeName
        );

        changes.push(
          ...obsoleteSearchIndexes,
          ...newSearchIndexes,
          ...updatedSearchIndexes
        );

        Object.keys(requestedScope.collections).forEach((requestedCollectionName) => {
          const obsoleteIndexes = getObsoleteIndexes(
            currentKeyspaceConfig,
            nextKeyspaceConfig,
            requestedBucketName,
            requestedScopeName,
            requestedCollectionName
          );

          const newIndexes = getNewIndexes(
            currentKeyspaceConfig,
            nextKeyspaceConfig,
            requestedBucketName,
            requestedScopeName,
            requestedCollectionName
          );

          const updatedIndexes = getUpdatedIndexes(
            currentKeyspaceConfig,
            nextKeyspaceConfig,
            requestedBucketName,
            requestedScopeName,
            requestedCollectionName
          );

          changes.push(...obsoleteIndexes, ...newIndexes, ...updatedIndexes);
        });
      }
    );
  });

  return changes;
}

/**
 * Return the access changes (users, and later roles) required
 * to meet the nextConfig, given the currentConfig.
 */
export function getCouchbaseAccessChanges(
  currentConfig: Partial<CouchbaseClusterCurrentConfig>,
  nextConfig: Partial<CouchbaseClusterConfig>
): CouchbaseClusterChange[] {
  const currentUsersConfig = currentConfig.users ?? [];
  const nextUsersConfig = nextConfig.users ?? [];

  const newUsers = getNewUsers(currentUsersConfig, nextUsersConfig);
  const updatedUsers = getUpdatedUsers(currentUsersConfig, nextUsersConfig);
  const obsoleteUsers = getObsoleteUsers(currentUsersConfig, nextUsersConfig);

  return [...newUsers, ...updatedUsers, ...obsoleteUsers];
}

/**
 * Return all changes required to meet the nextConfig, given the currentConfig.
 * All changes are given in the order they should be applied, in order to minimize operational risks.
 *
 * @param currentConfig
 * @param nextConfig
 */
export function getCouchbaseClusterChanges(
  currentConfig: Partial<CouchbaseClusterCurrentConfig>,
  nextConfig: Partial<CouchbaseClusterConfig>
): CouchbaseClusterChange[] {
  return [
    ...getCouchbaseKeyspaceChanges(currentConfig, nextConfig),
    ...getCouchbaseAccessChanges(currentConfig, nextConfig),
  ];
}

/**
 * Return buckets to drop because they are no longer required.
 */
function getObsoleteBuckets(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces']
): CouchbaseClusterChange[] {
  const currentBuckets = Object.keys(currentConfig);
  const requestedBuckets = Object.keys(nextConfig);

  return currentBuckets
    .filter((b) => !requestedBuckets.includes(b))
    .map((b) => ({
      type: 'dropBucket',
      name: b,
    }));
}

/**
 * Return scopes to drop because they are no longer required.
 */
function getObsoleteScopes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string
): CouchbaseClusterChangeDropScope[] {
  const currentScopes = Object.keys(currentConfig[bucketName]?.scopes || []);
  const requestedScopes = Object.keys(nextConfig[bucketName].scopes);

  return currentScopes
    .filter((b) => !requestedScopes.includes(b) && !systemScopes.includes(b))
    .map((b) => ({
      type: 'dropScope',
      name: b,
      bucket: bucketName,
    }));
}

function getObsoleteCollections(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string
): CouchbaseClusterChangeDropCollection[] {
  const currentCollections = Object.keys(
    currentConfig[bucketName]?.scopes[scopeName]?.collections ?? []
  );
  const requestedCollections = Object.keys(
    nextConfig[bucketName].scopes[scopeName].collections
  );

  return currentCollections
    .filter((b) => !requestedCollections.includes(b))
    .map((b) => ({
      type: 'dropCollection',
      name: b,
      bucket: bucketName,
      scope: scopeName,
    }));
}

function getNewCollections(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string
): CouchbaseClusterChangeCreateCollection[] {
  const currentCollections = Object.keys(
    currentConfig[bucketName]?.scopes[scopeName]?.collections ?? []
  );
  const requestedCollections = Object.keys(
    nextConfig[bucketName].scopes[scopeName].collections
  );

  return requestedCollections
    .filter((b) => !currentCollections.includes(b))
    .map((b) => {
      const requestedCollection = nextConfig[bucketName].scopes[scopeName].collections[b];
      invariant(requestedCollection, 'Collection definition not found.');

      return {
        type: 'createCollection',
        name: b,
        bucket: bucketName,
        scope: scopeName,
        ...requestedCollection,
      };
    });
}

function getNewScopes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string
): CouchbaseClusterChangeCreateScope[] {
  const currentScopes = Object.keys(currentConfig[bucketName]?.scopes || []);
  const requestedScopes = Object.keys(nextConfig[bucketName].scopes);

  return requestedScopes
    .filter((b) => !currentScopes.includes(b))
    .map((b) => ({
      type: 'createScope',
      bucket: bucketName,
      name: b,
    }));
}

function getNewBuckets(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces']
): CouchbaseClusterChangeCreateBucket[] {
  const currentBuckets = Object.keys(currentConfig);
  const requestedBuckets = Object.keys(nextConfig);

  return requestedBuckets
    .filter((b) => !currentBuckets.includes(b))
    .map((b) => ({
      type: 'createBucket',
      config: {
        ...nextConfig[b],
        name: b,
      },
    }));
}

function getUpdatedBuckets(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces']
): Array<CouchbaseClusterChangeRecreateBucket | CouchbaseClusterChangeUpdateBucket> {
  const updatableProperties = [
    'flushEnabled',
    'ramQuotaMB',
    'numReplicas',
    'replicaIndexes',
    'evictionPolicy',
    'maxExpiry',
    'compressionMode',
    'minimumDurabilityLevel',
    'historyRetentionCollectionDefault',
    'historyRetentionBytes',
    'historyRetentionDuration',
    'maxTTL',
    'durabilityMinLevel',
    'ejectionMethod',
  ] satisfies Array<keyof UpdateBucketSettings>;

  const currentBuckets = Object.keys(currentConfig);
  const requestedBuckets = Object.keys(nextConfig);

  const changes = requestedBuckets
    .map((b) => {
      if (!currentBuckets.includes(b)) {
        return;
      }

      const currentBucket = currentConfig[b];
      const requestedBucket = nextConfig[b];

      invariant(currentBucket, 'Missing current bucket definition.');
      invariant(requestedBucket, 'Missing next bucket definition.');

      const propertiesToCompare = [
        ...Object.keys(currentBucket),
        ...Object.keys(requestedBucket),
      ] as Array<keyof CouchbaseClusterBucketConfig>;

      const changedBucketProperties = propertiesToCompare.filter((propertyName) => {
        if (propertyName === 'scopes') return false;
        return currentBucket[propertyName] !== requestedBucket[propertyName];
      });

      if (changedBucketProperties.length === 0) {
        return;
      }

      const bucketCanBeUpdated = changedBucketProperties.every((p) =>
        updatableProperties.includes(p as never)
      );

      if (bucketCanBeUpdated) {
        return {
          type: 'updateBucket',
          config: {
            name: b,
            ...requestedBucket,
          },
        };
      }

      return {
        type: 'recreateBucket',
        config: {
          name: b,
          ...requestedBucket,
        },
      };
    })
    .filter((e) => e !== undefined);

  return changes as Array<
    CouchbaseClusterChangeRecreateBucket | CouchbaseClusterChangeUpdateBucket
  >;
}

function getUpdatedCollections(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string
): Array<CouchbaseClusterChangeUpdateCollection> {
  const currentCollections = Object.keys(
    currentConfig[bucketName]?.scopes[scopeName]?.collections ?? []
  );
  const requestedCollections = Object.keys(
    nextConfig[bucketName].scopes[scopeName].collections
  );

  return requestedCollections
    .filter((b) => {
      if (!currentCollections.includes(b)) {
        return false;
      }

      const currentCollection =
        currentConfig[bucketName]?.scopes[scopeName]?.collections[b];
      const requestedCollection =
        nextConfig[bucketName]?.scopes[scopeName]?.collections[b];

      invariant(currentCollection, 'Missing current collection definition.');
      invariant(requestedCollection, 'Missing next collection definition.');

      const collectionHasChanged =
        currentCollection.history !== requestedCollection.history ||
        currentCollection.maxExpiry !== requestedCollection.maxExpiry;

      return collectionHasChanged;
    })
    .map((b) => {
      const requestedCollection =
        nextConfig[bucketName]?.scopes[scopeName]?.collections[b];

      invariant(requestedCollection, 'Missing next collection definition.');

      return {
        ...requestedCollection,
        type: 'updateCollection',
        name: b,
        bucket: bucketName,
        scope: scopeName,
      };
    });
}

function getObsoleteIndexes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string,
  collectionName: string
): CouchbaseClusterChangeDropIndex[] {
  const currentIndexes = Object.keys(
    currentConfig[bucketName]?.scopes[scopeName]?.collections[collectionName]?.indexes ??
      {}
  );
  const requestedIndexes = Object.keys(
    nextConfig[bucketName].scopes[scopeName].collections[collectionName]?.indexes ?? {}
  );

  return currentIndexes
    .filter((b) => !requestedIndexes.includes(b))
    .map((b) => ({
      type: 'dropIndex',
      name: b,
      bucket: bucketName,
      scope: scopeName,
      collection: collectionName,
    }));
}

function getNewIndexes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string,
  collectionName: string
): CouchbaseClusterChangeCreateIndex[] {
  const currentIndexes = Object.keys(
    currentConfig[bucketName]?.scopes[scopeName]?.collections[collectionName]?.indexes ??
      {}
  );
  const requestedIndexes = Object.keys(
    nextConfig[bucketName].scopes[scopeName].collections[collectionName]?.indexes ?? {}
  );

  return requestedIndexes
    .filter((b) => !currentIndexes.includes(b))
    .map((b) => {
      const requestedIndex =
        nextConfig[bucketName]?.scopes[scopeName]?.collections[collectionName]?.indexes?.[
          b
        ];

      invariant(requestedIndex, 'Index definition not found.');

      return {
        ...requestedIndex,
        type: 'createIndex',
        name: b,
        bucket: bucketName,
        scope: scopeName,
        collection: collectionName,
      };
    });
}

function getUpdatedIndexes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string,
  collectionName: string
): Array<CouchbaseClusterChangeRecreateIndex | CouchbaseClusterChangeUpdateIndex> {
  const requestedIndexes = Object.keys(
    nextConfig[bucketName].scopes[scopeName].collections[collectionName]?.indexes ?? {}
  );

  const changes = requestedIndexes
    .map((b) => {
      const currentIndex =
        currentConfig[bucketName]?.scopes[scopeName]?.collections[collectionName]
          ?.indexes?.[b];
      const requestedIndex =
        nextConfig[bucketName]?.scopes[scopeName]?.collections[collectionName]?.indexes?.[
          b
        ];

      if (!currentIndex) {
        return;
      }

      invariant(currentIndex, 'Current index definition not found.');
      invariant(requestedIndex, 'Requested index definition not found.');

      const changedProperties: CouchbaseClusterChangeRecreateIndex['changedProperties'] =
        [];

      if (!areSameIndexKeys(requestedIndex.keys, currentIndex.keys)) {
        changedProperties.push('keys');
      }

      if (
        normalizeWhereClause(requestedIndex.where) !==
        normalizeWhereClause(currentIndex.where)
      ) {
        changedProperties.push('where');
      }

      if (!areSameIndexOptions(requestedIndex.with, currentIndex.with)) {
        changedProperties.push('with');
      }

      if (changedProperties.length > 0) {
        return {
          type: 'recreateIndex',
          name: b,
          bucket: bucketName,
          scope: scopeName,
          collection: collectionName,
          changedProperties,
          ...requestedIndex,
        } as const;
      }

      if (getNumReplicas(requestedIndex) !== getNumReplicas(currentIndex)) {
        return {
          type: 'updateIndex',
          name: b,
          bucket: bucketName,
          scope: scopeName,
          collection: collectionName,
          ...requestedIndex,
        } as const;
      }
    })
    .filter((c) => c !== undefined);

  return changes as Array<
    CouchbaseClusterChangeRecreateIndex | CouchbaseClusterChangeUpdateIndex
  >;
}

function getNumReplicas(index: CouchbaseClusterCollectionIndexConfig) {
  return index.numReplicas ?? index.with?.num_replica ?? 0;
}

function findUser(
  users: CouchbaseClusterConfig['users'][number][],
  user: CouchbaseClusterConfig['users'][number]
) {
  return users.find((u) => {
    const { username, domain = 'local' } = u;
    return username === user.username && domain === (user.domain ?? 'local');
  });
}

function getObsoleteUsers(
  currentConfig: CouchbaseClusterConfig['users'],
  nextConfig: CouchbaseClusterConfig['users']
): CouchbaseClusterChangeDropUser[] {
  const changes: CouchbaseClusterChangeDropUser[] = [];
  const requestedUsers: string[] = [];

  nextConfig.forEach(({ username, domain = 'local' }) => {
    requestedUsers.push(`${domain} ${username}`);
  });

  currentConfig.forEach((u) => {
    const { username, domain = 'local' } = u;
    if (!requestedUsers.includes(`${domain} ${username}`)) {
      changes.push({
        type: 'dropUser',
        user: {
          ...u,
          domain,
        },
      });
    }
  });

  return changes;
}

function getUpdatedUsers(
  currentConfig: CouchbaseClusterConfig['users'],
  nextConfig: CouchbaseClusterConfig['users']
): Array<
  | CouchbaseClusterChangeUpdateUser
  | CouchbaseClusterChangeRecreateUser
  | CouchbaseClusterChangeUpdateUserPassword
> {
  const changes: Array<
    | CouchbaseClusterChangeUpdateUser
    | CouchbaseClusterChangeRecreateUser
    | CouchbaseClusterChangeUpdateUserPassword
  > = [];
  const requestedUsers: string[] = [];

  nextConfig.forEach(({ username, domain = 'local' }) => {
    requestedUsers.push(`${domain} ${username}`);
  });

  currentConfig.forEach((currentUser) => {
    const { username, domain = 'local' } = currentUser;
    if (requestedUsers.includes(`${domain} ${username}`)) {
      const nextUser = findUser(nextConfig, currentUser);
      invariant(nextUser, 'Requested user definition not found.');

      if (
        currentUser.password &&
        nextUser.password &&
        nextUser.password !== currentUser.password
      ) {
        return changes.push({
          type: 'updateUserPassword',
          username: currentUser.username,
          password: currentUser.password,
          newPassword: nextUser.password,
        });
      }

      if (!currentUser.password && nextUser.password) {
        return changes.push({
          type: 'recreateUser',
          user: {
            ...nextUser,
            domain,
          },
        });
      }

      if (
        nextUser.domain !== currentUser.domain ||
        nextUser.displayName !== currentUser.displayName ||
        nextUser.groups !== currentUser.groups ||
        JSON.stringify(nextUser.roles) !== JSON.stringify(currentUser.roles)
      ) {
        return changes.push({
          type: 'updateUser',
          user: {
            ...nextUser,
            domain,
          },
        });
      }
    }
  });

  return changes;
}

function getNewUsers(
  currentConfig: CouchbaseClusterConfig['users'],
  nextConfig: CouchbaseClusterConfig['users']
): CouchbaseClusterChangeCreateUser[] {
  const changes: CouchbaseClusterChangeCreateUser[] = [];
  const existingUsers: string[] = [];

  currentConfig.forEach(({ username, domain = 'local' }) => {
    existingUsers.push(`${domain} ${username}`);
  });

  nextConfig.forEach((u) => {
    const { username, domain = 'local' } = u;
    if (!existingUsers.includes(`${domain} ${username}`)) {
      changes.push({
        type: 'createUser',
        user: {
          ...u,
          domain,
        },
      });
    }
  });

  return changes;
}

function getObsoleteSearchIndexes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string
): CouchbaseClusterChangeDropSearchIndex[] {
  const currentIndexes =
    currentConfig[bucketName]?.scopes[scopeName]?.searchIndexes ?? {};
  const requestedIndexes = Object.keys(
    nextConfig[bucketName]?.scopes[scopeName]?.searchIndexes ?? {}
  );

  return Object.entries(currentIndexes)
    .filter(([indexConfigName]) => !requestedIndexes.includes(indexConfigName))
    .map(([indexConfigName, currentIndex]) => ({
      type: 'dropSearchIndex' as const,
      name: indexConfigName,
      indexName: resolveSearchIndexDefinition(currentIndex, bucketName, scopeName).name,
      bucket: bucketName,
      scope: scopeName,
    }));
}

function getNewSearchIndexes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string
): CouchbaseClusterChangeCreateSearchIndex[] {
  const currentIndexes = Object.keys(
    currentConfig[bucketName]?.scopes[scopeName]?.searchIndexes ?? {}
  );
  const requestedIndexes = nextConfig[bucketName]?.scopes[scopeName]?.searchIndexes ?? {};

  return Object.entries(requestedIndexes)
    .filter(([indexConfigName]) => !currentIndexes.includes(indexConfigName))
    .map(([indexConfigName, requestedIndexFn]) => ({
      type: 'createSearchIndex' as const,
      name: indexConfigName,
      bucket: bucketName,
      scope: scopeName,
      configFn: requestedIndexFn,
      config: resolveSearchIndexDefinition(requestedIndexFn, bucketName, scopeName),
    }));
}

function getUpdatedSearchIndexes(
  currentConfig: CouchbaseClusterCurrentConfig['keyspaces'],
  nextConfig: CouchbaseClusterConfig['keyspaces'],
  bucketName: string,
  scopeName: string
): CouchbaseClusterChangeUpdateSearchIndex[] {
  const currentIndexes =
    currentConfig[bucketName]?.scopes[scopeName]?.searchIndexes ?? {};
  const requestedIndexes = nextConfig[bucketName]?.scopes[scopeName]?.searchIndexes ?? {};

  return Object.entries(requestedIndexes).flatMap(
    ([indexConfigName, requestedIndexFn]) => {
      const currentIndex = currentIndexes[indexConfigName];

      if (currentIndex === undefined) return [];

      const requestedIndexConfig = resolveSearchIndexDefinition(
        requestedIndexFn,
        bucketName,
        scopeName
      );
      const currentIndexConfig = resolveSearchIndexDefinition(
        currentIndex,
        bucketName,
        scopeName
      );

      if (areSameSearchIndexDefinitions(currentIndexConfig, requestedIndexConfig))
        return [];

      return [
        {
          type: 'updateSearchIndex' as const,
          name: indexConfigName,
          bucket: bucketName,
          scope: scopeName,
          configFn: requestedIndexFn,
          config: requestedIndexConfig,
        },
      ];
    }
  );
}
