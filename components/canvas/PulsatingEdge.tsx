'use client';

import React from 'react';
import {
  BaseEdge,
  EdgeProps,
  getBezierPath,
} from '@xyflow/react';
import { useWorkflowStore } from '@/store/workflowStore';

export function PulsatingEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const targetNodeState = useWorkflowStore((s) => 
    s.nodes.find((n) => n.id === target)?.data?.executionState
  );

  const isRunning = targetNodeState === 'running';



  return (
    <>
      <path
        id={id}
        style={style}
        className={`react-flow__edge-path ${isRunning ? 'edge-running' : ''}`}
        d={edgePath}
        markerEnd={markerEnd}
      />
      {/* Invisible wider path for easier selection/interaction */}
      <path
        d={edgePath}
        fill="none"
        strokeOpacity={0}
        strokeWidth={20}
        className="react-flow__edge-interaction"
      />
    </>
  );
}
