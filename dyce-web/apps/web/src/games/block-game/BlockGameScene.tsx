'use client';

import { useRef, useState, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Matrix4, type Mesh } from 'three';
import {
  initialState,
  trySwap,
  tick,
  type BlockGameState,
  type Color,
  type Pos,
} from '@ar-shared/schemas';

type Props = {
  anchorPose: Matrix4;
  onScore: (score: number) => void;
  onGameOver: (finalScore: number) => void;
};

const COLOR_MAP: Record<Color, string> = {
  red: '#e74c3c',
  blue: '#3498db',
  green: '#2ecc71',
  yellow: '#f1c40f',
  purple: '#9b59b6',
};

const CELL_SIZE = 0.07; // 7 cm per cell
const GAP = 0.01;
const GRID_COLS = 4;
const GRID_ROWS = 4;
const GRID_W = GRID_COLS * (CELL_SIZE + GAP) - GAP;
const GRID_H = GRID_ROWS * (CELL_SIZE + GAP) - GAP;
const TABLE_Y = 0.76;

function cellPos(row: number, col: number): [number, number, number] {
  const x = col * (CELL_SIZE + GAP) - GRID_W / 2 + CELL_SIZE / 2;
  const z = row * (CELL_SIZE + GAP) - GRID_H / 2 + CELL_SIZE / 2;
  return [x, TABLE_Y + 0.035, z];
}

export function BlockGameScene({ anchorPose, onScore, onGameOver }: Props) {
  const [state, setState] = useState<BlockGameState>(() => initialState(Date.now()));
  const [selected, setSelected] = useState<Pos | null>(null);
  const [animating, setAnimating] = useState(false);
  const lastMs = useRef<number>(0);
  const reported = useRef(false);

  useFrame((_, delta) => {
    if (state.over) return;
    const deltaMs = delta * 1000;
    setState((prev) => {
      const next = tick(prev, deltaMs);
      if (next.over && !reported.current) {
        reported.current = true;
        setTimeout(() => onGameOver(next.score), 500);
      }
      return next;
    });
    lastMs.current += deltaMs;
  });

  const handleCellClick = useCallback(
    (pos: Pos) => {
      if (state.over || animating) return;

      if (!selected) {
        setSelected(pos);
        return;
      }

      if (selected.row === pos.row && selected.col === pos.col) {
        setSelected(null);
        return;
      }

      const next = trySwap(state, selected, pos);
      setSelected(null);

      if (!next) return; // invalid swap — deselect

      setAnimating(true);
      setState(next);
      onScore(next.score);
      setTimeout(() => setAnimating(false), 300);
    },
    [state, selected, animating, onScore],
  );

  const timeRatio = state.timeLeftMs / 60_000;

  return (
    <group matrixAutoUpdate={false} matrix={anchorPose}>
      {/* Grid base plate */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, TABLE_Y + 0.001, 0]}
      >
        <planeGeometry args={[GRID_W + 0.02, GRID_H + 0.02]} />
        <meshStandardMaterial color="#1a1a2e" />
      </mesh>

      {/* Blocks */}
      {state.grid.map((row, r) =>
        row.map((cell, c) => {
          if (!cell) return null;
          const [x, y, z] = cellPos(r, c);
          const isSelected = selected?.row === r && selected?.col === c;
          return (
            <BlockMesh
              key={`${r}-${c}`}
              position={[x, y + (isSelected ? 0.015 : 0), z]}
              color={COLOR_MAP[cell.color]}
              selected={isSelected}
              onClick={() => handleCellClick({ row: r, col: c })}
            />
          );
        }),
      )}

      {/* Timer bar — floating above grid */}
      <mesh position={[0, TABLE_Y + 0.12, -GRID_H / 2 - 0.03]}>
        <boxGeometry args={[GRID_W * timeRatio, 0.012, 0.012]} />
        <meshStandardMaterial
          color={timeRatio > 0.4 ? '#2ecc71' : timeRatio > 0.15 ? '#f1c40f' : '#e74c3c'}
          emissive={timeRatio > 0.4 ? '#2ecc71' : '#e74c3c'}
          emissiveIntensity={0.4}
        />
      </mesh>

      <ambientLight intensity={0.6} />
      <pointLight position={[0, TABLE_Y + 0.8, 0]} intensity={1.2} />
    </group>
  );
}

type BlockMeshProps = {
  position: [number, number, number];
  color: string;
  selected: boolean;
  onClick: () => void;
};

function BlockMesh({ position, color, selected, onClick }: BlockMeshProps) {
  const ref = useRef<Mesh>(null);
  return (
    <mesh
      ref={ref}
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <boxGeometry args={[CELL_SIZE, 0.07, CELL_SIZE]} />
      <meshStandardMaterial
        color={color}
        emissive={selected ? color : '#000000'}
        emissiveIntensity={selected ? 0.5 : 0}
        roughness={0.4}
        metalness={0.1}
      />
    </mesh>
  );
}
