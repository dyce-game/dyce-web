'use client';

import { useRef, useState, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Matrix4, type Mesh } from 'three';
import {
  initialState,
  putt,
  nextHole,
  totalScore,
  totalPar,
  type GameState,
  type Vec2,
} from './engine';

type Props = {
  anchorPose: Matrix4;
  onHoleComplete: (holeId: number, strokes: number, par: number) => void;
  onGameOver: (totalStrokes: number, totalPar: number) => void;
};

const TABLE_Y = 0.76;
const FIELD_SCALE = 1; // engine coords are already in metres

type AimState = {
  dragging: boolean;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
};

type BallAnim = {
  trajectory: Vec2[];
  frame: number;
  active: boolean;
};

const MAX_POWER = 0.4; // m/s max launch speed (scaled from drag distance)
const DRAG_SCALE = 400; // pixels per m/s

export function MiniGolfScene({ anchorPose, onHoleComplete, onGameOver }: Props) {
  const [game, setGame] = useState<GameState>(initialState);
  const [aim, setAim] = useState<AimState>({ dragging: false, startX: 0, startY: 0, currentX: 0, currentY: 0 });
  const [ballAnim, setBallAnim] = useState<BallAnim>({ trajectory: [], frame: 0, active: false });
  const [ballPos, setBallPos] = useState<Vec2>(() => initialState().ball.pos);
  const [showNextBtn, setShowNextBtn] = useState(false);
  const reported = useRef(false);

  useFrame(() => {
    if (!ballAnim.active) return;
    const next = ballAnim.frame + 1;
    if (next >= ballAnim.trajectory.length) {
      setBallAnim((a) => ({ ...a, active: false }));
      return;
    }
    setBallPos(ballAnim.trajectory[next]);
    setBallAnim((a) => ({ ...a, frame: next }));
  });

  const handlePointerDown = useCallback(
    (e: { clientX: number; clientY: number }) => {
      if (ballAnim.active || game.phase !== 'aiming') return;
      setAim({ dragging: true, startX: e.clientX, startY: e.clientY, currentX: e.clientX, currentY: e.clientY });
    },
    [ballAnim.active, game.phase],
  );

  const handlePointerMove = useCallback(
    (e: { clientX: number; clientY: number }) => {
      if (!aim.dragging) return;
      setAim((a) => ({ ...a, currentX: e.clientX, currentY: e.clientY }));
    },
    [aim.dragging],
  );

  const handlePointerUp = useCallback(() => {
    if (!aim.dragging || ballAnim.active) return;

    const dx = aim.currentX - aim.startX;
    const dz = aim.currentY - aim.startY; // screen Y → world Z

    const rawSpeed = Math.sqrt(dx * dx + dz * dz) / DRAG_SCALE;
    const speed = Math.min(rawSpeed, MAX_POWER);

    if (speed < 0.005) {
      setAim((a) => ({ ...a, dragging: false }));
      return;
    }

    // Drag back = shoot forward (invert direction)
    const vel: Vec2 = { x: (-dx / (aim.currentX - aim.startX || 1)) * speed, z: (-dz / (aim.currentY - aim.startY || 1)) * speed };
    // Re-normalize direction × speed
    const mag = Math.sqrt((aim.currentX - aim.startX) ** 2 + (aim.currentY - aim.startY) ** 2);
    const finalVel: Vec2 = {
      x: (-(aim.currentX - aim.startX) / mag) * speed,
      z: (-(aim.currentY - aim.startY) / mag) * speed,
    };

    setAim((a) => ({ ...a, dragging: false }));

    const { state: nextGame, trajectory, holed } = putt(game, finalVel);
    setBallAnim({ trajectory: [game.ball.pos, ...trajectory], frame: 0, active: true });
    setGame(nextGame);

    const delay = trajectory.length * 50 + 300;
    setTimeout(() => {
      setBallPos(nextGame.ball.pos);
      if (nextGame.phase === 'holed' || nextGame.phase === 'forfeit') {
        const hole = game.holes[game.currentHole];
        onHoleComplete(hole.id, nextGame.strokes, hole.par);
        setShowNextBtn(true);
      } else if (nextGame.phase === 'finished' && !reported.current) {
        reported.current = true;
        onGameOver(totalScore(nextGame), totalPar(nextGame));
      }
    }, delay);
  }, [aim, ballAnim.active, game, onHoleComplete, onGameOver]);

  const handleNextHole = useCallback(() => {
    setShowNextBtn(false);
    reported.current = false;
    setGame((prev) => {
      const next = nextHole(prev);
      setBallPos(next.ball.pos);
      if (next.phase === 'finished') {
        onGameOver(totalScore(prev), totalPar(prev));
      }
      return next;
    });
  }, [onGameOver]);

  const currentHoleData = game.holes[game.currentHole];

  // Aim arrow direction (invert drag for arrow display)
  const aimDx = aim.dragging ? -(aim.currentX - aim.startX) : 0;
  const aimDz = aim.dragging ? -(aim.currentY - aim.startY) : 0;
  const aimMag = Math.sqrt(aimDx * aimDx + aimDz * aimDz);
  const aimNorm = aimMag > 1 ? { x: aimDx / aimMag, z: aimDz / aimMag } : null;
  const aimLen = Math.min(aimMag / DRAG_SCALE, MAX_POWER) * 1.5;

  return (
    <>
      {/* Touch capture overlay */}
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 10, touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      {/* Next hole button */}
      {showNextBtn && (
        <div
          style={{
            position: 'fixed',
            bottom: 100,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 50,
          }}
        >
          <button
            onClick={handleNextHole}
            style={{
              padding: '14px 40px',
              background: '#6c63ff',
              color: '#fff',
              border: 'none',
              borderRadius: 28,
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {game.currentHole + 1 >= game.holes.length
              ? 'See results →'
              : `Hole ${game.currentHole + 2} →`}
          </button>
        </div>
      )}

      {/* R3F scene */}
      <group
        matrixAutoUpdate={false}
        matrix={anchorPose}
      >
        {/* Green */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TABLE_Y + 0.001, 0]}>
          <planeGeometry args={[1.1, 0.65]} />
          <meshStandardMaterial color="#2d6a4f" />
        </mesh>

        {/* Walls */}
        {currentHoleData.walls.map((wall, i) => {
          const mx = (wall.a.x + wall.b.x) / 2;
          const mz = (wall.a.z + wall.b.z) / 2;
          const len = Math.sqrt((wall.b.x - wall.a.x) ** 2 + (wall.b.z - wall.a.z) ** 2);
          const angle = Math.atan2(wall.b.z - wall.a.z, wall.b.x - wall.a.x);
          return (
            <mesh
              key={i}
              position={[mx * FIELD_SCALE, TABLE_Y + 0.015, mz * FIELD_SCALE]}
              rotation={[0, -angle, 0]}
            >
              <boxGeometry args={[len * FIELD_SCALE, 0.03, 0.012]} />
              <meshStandardMaterial color="#c8a96e" roughness={0.6} />
            </mesh>
          );
        })}

        {/* Bumpers */}
        {currentHoleData.bumpers.map((b, i) => (
          <mesh key={i} position={[b.pos.x * FIELD_SCALE, TABLE_Y + 0.015, b.pos.z * FIELD_SCALE]}>
            <cylinderGeometry args={[b.radius * FIELD_SCALE, b.radius * FIELD_SCALE, 0.03, 20]} />
            <meshStandardMaterial color="#e74c3c" roughness={0.4} />
          </mesh>
        ))}

        {/* Hole cup */}
        <mesh
          position={[currentHoleData.holePos.x * FIELD_SCALE, TABLE_Y + 0.001, currentHoleData.holePos.z * FIELD_SCALE]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.022, 24]} />
          <meshStandardMaterial color="#111" />
        </mesh>

        {/* Flag */}
        <FlagMesh pos={currentHoleData.holePos} />

        {/* Ball */}
        <mesh position={[ballPos.x * FIELD_SCALE, TABLE_Y + 0.012, ballPos.z * FIELD_SCALE]}>
          <sphereGeometry args={[0.012, 16, 16]} />
          <meshStandardMaterial color="#f0f0f0" roughness={0.2} metalness={0.1} />
        </mesh>

        {/* Aim arrow */}
        {aimNorm && aimLen > 0.01 && (
          <mesh
            position={[
              (ballPos.x + aimNorm.x * aimLen * 0.5) * FIELD_SCALE,
              TABLE_Y + 0.014,
              (ballPos.z + aimNorm.z * aimLen * 0.5) * FIELD_SCALE,
            ]}
            rotation={[0, -Math.atan2(aimNorm.z, aimNorm.x), 0]}
          >
            <boxGeometry args={[aimLen * FIELD_SCALE, 0.004, 0.006]} />
            <meshBasicMaterial color="#ffffffaa" />
          </mesh>
        )}

        <ambientLight intensity={0.6} />
        <directionalLight position={[0.3, 1, 0.5]} intensity={1} />
      </group>
    </>
  );
}

function FlagMesh({ pos }: { pos: Vec2 }) {
  const poleRef = useRef<Mesh>(null);
  return (
    <group position={[pos.x, TABLE_Y, pos.z]}>
      {/* Pole */}
      <mesh ref={poleRef} position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.002, 0.002, 0.09, 8]} />
        <meshStandardMaterial color="#aaa" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* Flag */}
      <mesh position={[0.015, 0.082, 0]}>
        <boxGeometry args={[0.025, 0.014, 0.001]} />
        <meshStandardMaterial color="#e74c3c" />
      </mesh>
    </group>
  );
}
