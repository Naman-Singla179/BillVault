// Runtime bridge telling Redux store & slices whether cloud sync (Supabase)
// is currently active so Demo Mode / Jest tests keep using localStorage.

let activeCloudConfig = null;

export function setCloudSyncConfig(config) {
  activeCloudConfig = config && config.userId ? config : null;
}

export function getCloudSyncConfig() {
  return activeCloudConfig;
}

export function isCloudSyncEnabled() {
  return Boolean(activeCloudConfig?.userId);
}
