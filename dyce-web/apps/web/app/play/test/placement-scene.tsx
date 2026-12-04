'use client';

/** Red cube placed at the AR anchor — the Phase 1 placement test scene. */
export function PlacementTestScene() {
  return (
    <mesh position={[0, 0.05, 0]}>
      <boxGeometry args={[0.1, 0.1, 0.1]} />
      <meshStandardMaterial color="#ff4444" />
    </mesh>
  );
}
