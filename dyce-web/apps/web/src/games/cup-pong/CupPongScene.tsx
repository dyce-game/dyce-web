'use client';

import { useRef, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, Matrix4, Mesh } from 'three';
import {
  initialState,
  simulateThrow,
  applyThrow,
  isGameOver,
  buildCups,
  type GameState,
  type Vec3,
} from './engine';

type Props = {
  anchorPose: Matrix4;
  onScore: (score: number) => void;
  onGameOver: (finalScore: number) => void;
};

type BallAnim = {
  trajectory: Vec3[];
  frame: number;
  active: boolean;
};

const TABLE_HEIGHT = 0.76; // standard table 76 cm

export function CupPongScene({ anchorPose, onScore, onGameOver }: Props) {
  const [gameState, setGameState] = useState<GameState>(initialState(10));
  const [ballPos, setBallPos] = useState<Vec3 | null>(null);
  const [ballAnim, setBallAnim] = useState<BallAnim>({ trajectory: [], frame: 0, active: false });
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');
  const { size } = useThree();

  const dragStart = useRef<{ x: number; y: number } | null>(null);

  // Advance ball along pre-computed trajectory
  useFrame(() => {
    if (!ballAnim.active) return;
    const next = ballAnim.frame + 1;
    if (next >= ballAnim.trajectory.length) {
      setBallAnim((a) => ({ ...a, active: false }));
      setBallPos(null);
      return;
    }
    setBallPos(ballAnim.trajectory[next]);
    setBallAnim((a) => ({ ...a, frame: next }));
  });

  const handlePointerDown = useCallback(
    (e: { clientX: number; clientY: number }) => {
      if (ballAnim.active) return;
      dragStart.current = { x: e.clientX, y: e.clientY };
    },
    [ballAnim.active],
  );

  const handlePointerUp = useCallback(
    (e: { clientX: number; clientY: number }) => {
      if (!dragStart.current || ballAnim.active) return;
      const dx = e.clientX - dragStart.current.x;
      const dy = e.clientY - dragStart.current.y; // negative = swipe up
      dragStart.current = null;

      // Only treat upward swipes as throws
      if (dy > -20) return;

      // Map swipe magnitude to throw velocity
      const swipeMag = Math.min(Math.sqrt(dx * dx + dy * dy), 300);
      const speed = 2 + (swipeMag / 300) * 4; // 2–6 m/s
      const angleX = (dx / size.width) * 0.6; // lateral aim ±0.3 rad

      // Launch from just below camera, 0.5 m in front of anchor
      const launch: Vec3 = { x: 0 + angleX * 0.5, y: TABLE_HEIGHT + 0.4, z: -0.5 };
      const vel: Vec3 = {
        x: angleX * speed,
        y: speed * 0.6,
        z: speed * 0.9,
      };

      const filled = gameState.cups.filter((c) => c.filled);
      const { result, trajectory } = simulateThrow(launch, vel, filled);

      setBallPos(launch);
      setBallAnim({ trajectory: [launch, ...trajectory], frame: 0, active: true });

      setGameState((prev) => {
        const next = applyThrow(prev, result);

        if (result.kind === 'sink') {
          setFeedbackMsg('🎉 Splash!');
          onScore(next.score);
        } else if (result.kind === 'bounce') {
          setFeedbackMsg('😬 Rimmed out');
        } else {
          setFeedbackMsg('💨 Miss');
        }

        setTimeout(() => setFeedbackMsg(''), 1200);

        if (isGameOver(next)) {
          setTimeout(() => onGameOver(next.score), 1800);
        }

        return next;
      });
    },
    [ballAnim.active, gameState, size.width, onScore, onGameOver],
  );

  return (
    <group
      matrixAutoUpdate={false}
      matrix={anchorPose}
      onPointerDown={handlePointerDown as never}
      onPointerUp={handlePointerUp as never}
    >
      {/* Table surface (subtle plane) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TABLE_HEIGHT, 0]}>
        <planeGeometry args={[1.2, 2.4]} />
        <meshStandardMaterial color="#d4a96a" transparent opacity={0.25} />
      </mesh>

      {/* Cups */}
      {gameState.cups.map((cup) =>
        cup.filled ? (
          <CupMesh key={cup.id} position={cup.position} />
        ) : null,
      )}

      {/* Ball */}
      {ballPos && (
        <mesh position={[ballPos.x, ballPos.y, ballPos.z]}>
          <sphereGeometry args={[0.02, 16, 16]} />
          <meshStandardMaterial color="#f0f0f0" roughness={0.3} metalness={0.1} />
        </mesh>
      )}

      {/* Throw count indicator — floating cubes */}
      {Array.from({ length: gameState.throwsLeft }).map((_, i) => (
        <mesh key={i} position={[-0.5 + i * 0.1, TABLE_HEIGHT + 0.05, -0.55]}>
          <boxGeometry args={[0.025, 0.025, 0.025]} />
          <meshStandardMaterial color="#6c63ff" />
        </mesh>
      ))}

      <ambientLight intensity={0.7} />
      <pointLight position={[0, TABLE_HEIGHT + 1, 0]} intensity={1.2} />
    </group>
  );
}

function CupMesh({ position }: { position: Vec3 }) {
  const meshRef = useRef<Mesh>(null);
  return (
    <mesh ref={meshRef} position={[position.x, position.y + 0.06, position.z]}>
      {/* Cylinder approximating a cup — open top */}
      <cylinderGeometry args={[0.045, 0.035, 0.12, 24, 1, true]} />
      <meshStandardMaterial color="#ff4444" side={2} roughness={0.5} />
      {/* Cup bottom */}
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.002, 24]} />
        <meshStandardMaterial color="#cc3333" />
      </mesh>
    </mesh>
  );
}
