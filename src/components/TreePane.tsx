import React, { useState, useEffect, useCallback } from 'react';
import type { Theme } from '../lib/themes';
import { useWorkspaceStore } from '../store/workspaceStore';
import { listDir } from '../lib/tauriFs';
import type { DirEntry } from '../lib/tauriFs';

type TreeNode = {
  name: string;
  path: string;
  isDir: boolean;
  children?: TreeNode[];
  loaded?: boolean;
};

export type TreePaneProps = {
  paneId: string;
  theme: Theme;
};

export const TreePane: React.FC<TreePaneProps> = ({ theme }) => {
  const workspacePath = useWorkspaceStore((s) => s.workspacePath);
  const openFilePaths = useWorkspaceStore((s) => s.openFilePaths);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const focus = useWorkspaceStore((s) => s.focus);
  const startFileDrag = useWorkspaceStore((s) => s.startFileDrag);
  const clearFileDrag = useWorkspaceStore((s) => s.clearFileDrag);

  const [treeData, setTreeData] = useState<TreeNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [rootExpanded, setRootExpanded] = useState(true);

  const workspaceName = workspacePath
    ? workspacePath.split(/[\\/]/).filter(Boolean).pop() ?? workspacePath
    : 'workspace';

  // Load root directory when workspacePath changes
  useEffect(() => {
    if (!workspacePath) {
      setTreeData([]);
      setRootExpanded(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const entries = await listDir(workspacePath);
        if (cancelled) return;
        const nodes: TreeNode[] = entries.map((e: DirEntry) => ({
          name: e.name,
          path: e.path,
          isDir: e.isDir,
          children: e.isDir ? [] : undefined,
          loaded: !e.isDir,
        }));
        setTreeData(nodes);
      } catch {
        if (cancelled) return;
        setTreeData([]);
      }
    })();
    setRootExpanded(true);
    return () => { cancelled = true; };
  }, [workspacePath]);

  const toggleExpand = useCallback(async (node: TreeNode) => {
    if (!node.isDir) return;

    // If children not loaded yet, load them first before toggling expand
    if (!node.loaded) {
      try {
        const entries = await listDir(node.path);
        const children: TreeNode[] = entries.map((e: DirEntry) => ({
          name: e.name,
          path: e.path,
          isDir: e.isDir,
          children: e.isDir ? [] : undefined,
          loaded: !e.isDir,
        }));
        const updateChildren = (nodes: TreeNode[]): TreeNode[] =>
          nodes.map((n) => {
            if (n.path === node.path) {
              return { ...n, children, loaded: true };
            }
            if (n.children) {
              return { ...n, children: updateChildren(n.children) };
            }
            return n;
          });
        setTreeData((prev) => updateChildren(prev));
      } catch {
        return; // Don't toggle if loading failed
      }
    }

    // Toggle expand after children are guaranteed to be loaded
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(node.path)) {
        next.delete(node.path);
      } else {
        next.add(node.path);
      }
      return next;
    });
  }, []);

  const handleFileClick = useCallback((node: TreeNode, forceSplit: boolean = false) => {
    if (node.isDir) return;
    if (forceSplit) {
      const focusedPaneId = useWorkspaceStore.getState().focusedPaneId;
      if (focusedPaneId) {
        openFile(node.path, { splitFromPaneId: focusedPaneId });
      } else {
        openFile(node.path);
      }
    } else {
      openFile(node.path);
    }
    // Focus the editor pane that was just opened/updated
    const focusedPaneId = useWorkspaceStore.getState().focusedPaneId;
    if (focusedPaneId) {
      focus(focusedPaneId);
    }
  }, [openFile, focus]);

  // Get all open file paths for highlighting
  const openPaths = new Set(Object.values(openFilePaths));

  const renderNode = (node: TreeNode, depth: number): React.ReactNode => {
    const isExpanded = expanded.has(node.path);
    const isActive = openPaths.has(node.path);
    const paddingLeft = 12 + depth * 16;

    if (node.isDir) {
      return (
        <div key={node.path}>
          <div
            style={{
              paddingLeft,
              paddingRight: 12,
              paddingTop: 1,
              paddingBottom: 1,
              cursor: 'pointer',
              color: theme.sub,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              lineHeight: 1.8,
              userSelect: 'none',
            }}
            onClick={() => toggleExpand(node)}
          >
            <span style={{ marginRight: 4 }}>{isExpanded ? '▾' : '▸'}</span>
            {node.name}
          </div>
          {isExpanded && node.children && node.children.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    return (
      <div
        key={node.path}
        draggable
        style={{
          paddingLeft,
          paddingRight: 12,
          paddingTop: 1,
          paddingBottom: 1,
          cursor: 'pointer',
          color: isActive ? theme.accent : theme.muted,
          background: isActive ? theme.glowSoft : 'transparent',
          borderLeft: isActive ? `2px solid ${theme.accent}` : '2px solid transparent',
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 11,
          lineHeight: 1.8,
          userSelect: 'none',
        }}
        onClick={(e) => handleFileClick(node, e.metaKey || e.ctrlKey)}
        onMouseDown={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            handleFileClick(node, true);
          }
        }}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'copy';
          e.dataTransfer.setData('text/plain', node.path);
          startFileDrag(node.path);
        }}
        onDragEnd={() => clearFileDrag()}
      >
        {node.name}
      </div>
    );
  };

  return (
    <div
      style={{
        padding: '8px 0',
        height: '100%',
        overflow: 'auto',
      }}
    >
      <div
        style={{
          padding: '0 12px',
          color: theme.muted,
          fontWeight: 500,
          fontSize: 10,
          letterSpacing: 1,
          marginBottom: 4,
        }}
      >
        EXPLORER
      </div>
      {workspacePath && (
        <>
          <div
            style={{
              padding: '0 12px',
              cursor: 'pointer',
              color: theme.sub,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              lineHeight: 1.8,
              userSelect: 'none',
            }}
            onClick={() => setRootExpanded((prev) => !prev)}
          >
            <span style={{ marginRight: 4 }}>{rootExpanded ? '▾' : '▸'}</span>
            {workspaceName}
          </div>
          {rootExpanded && treeData.map((node) => renderNode(node, 1))}
        </>
      )}
    </div>
  );
};
