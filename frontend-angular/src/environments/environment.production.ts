// Production settings (used by `ng build`).
// The deployed site serves the Angular app and the SignalR hub from the same
// origin, so the hub URL is relative and works on any host (Render included).
export const environment = {
  production: true,
  hubUrl: '/whiteboardhub',
};
