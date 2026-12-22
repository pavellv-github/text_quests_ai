const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const resolve = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, name, platform) => {
  // Zustand 4's ESM build uses import.meta, but Expo emits a classic web script.
  if (platform === 'web' && name === 'zustand') {
    return context.resolveRequest({ ...context, isESMImport: false }, name, platform);
  }
  return (resolve ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
