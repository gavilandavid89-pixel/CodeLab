'use strict';

const crypto = require('node:crypto');

function safeTokenEqual(received, expected) {
  const a = Buffer.from(String(received || ''));
  const b = Buffer.from(String(expected || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Resolve the owner workspace for a PixelForge chunk upload.
 * Browser sessions keep their own account scope. A trusted native bridge
 * without a browser cookie is mapped through CodeLab's Neon ADMIN account.
 * Guest mode remains explicit and isolated.
 */
async function resolvePixelForgeUploadWorkspace(options) {
  const config = options || {};
  if (config.guestMode === true) return config.guestWorkspaceId;
  if (config.user) return config.userWorkspaceId(config.user);
  if (!safeTokenEqual(config.bridgeToken, config.bridgeSecret)) return null;
  return config.resolveAdminAgentWorkspace();
}

module.exports = { resolvePixelForgeUploadWorkspace, safeTokenEqual };
