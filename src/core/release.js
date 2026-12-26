// The renderer keeps a strong reference to everything it has drawn until the object itself (not
// only its geometry) says it is finished. Skipping this leaks a whole stage at every tunnel.
export function release(mesh, geometry = true) { if (geometry) mesh.geometry.dispose(); mesh.dispatchEvent({ type: 'dispose' }); mesh.removeFromParent(); }
