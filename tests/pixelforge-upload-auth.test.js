'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolvePixelForgeUploadWorkspace, safeTokenEqual } = require('../pixelforge-upload-auth');

test('browser session resolves to its own CodeLab workspace', async () => {
  const workspace = await resolvePixelForgeUploadWorkspace({
    user: { id: 'oauth-123', provider: 'github' },
    userWorkspaceId: user => 'ws_' + user.provider + '_' + user.id,
    bridgeToken: '',
    bridgeSecret: 'bridge-secret',
    resolveAdminAgentWorkspace: () => 'ws_local_admin'
  });
  assert.equal(workspace, 'ws_github_oauth-123');
});

test('trusted bridge resolves ADMIN workspace from Neon when no browser cookie exists', async () => {
  let resolved = 0;
  const workspace = await resolvePixelForgeUploadWorkspace({
    user: null,
    bridgeToken: 'bridge-secret',
    bridgeSecret: 'bridge-secret',
    resolveAdminAgentWorkspace: async () => {
      resolved += 1;
      return 'ws_local_admin';
    }
  });
  assert.equal(workspace, 'ws_local_admin');
  assert.equal(resolved, 1);
});

test('invalid or absent bridge credentials cannot resolve an account', async () => {
  let resolved = 0;
  const workspace = await resolvePixelForgeUploadWorkspace({
    user: null,
    bridgeToken: 'wrong-token',
    bridgeSecret: 'bridge-secret',
    resolveAdminAgentWorkspace: async () => {
      resolved += 1;
      return 'ws_local_admin';
    }
  });
  assert.equal(workspace, null);
  assert.equal(resolved, 0);
  assert.equal(safeTokenEqual('', 'bridge-secret'), false);
});

test('guest mode stays explicitly isolated from account and bridge identity', async () => {
  const workspace = await resolvePixelForgeUploadWorkspace({
    guestMode: true,
    guestWorkspaceId: 'ws_pixelforge_guest',
    user: { id: 'oauth-123', provider: 'github' },
    userWorkspaceId: () => 'ws_github_oauth-123',
    bridgeToken: 'bridge-secret',
    bridgeSecret: 'bridge-secret',
    resolveAdminAgentWorkspace: async () => 'ws_local_admin'
  });
  assert.equal(workspace, 'ws_pixelforge_guest');
});
