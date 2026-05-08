import React, { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { invoke } from '@tauri-apps/api/core';
import { spawn, type IPty } from 'tauri-pty';
import type { Theme } from '../lib/themes';
import { useWorkspaceStore } from '../store/workspaceStore';

export type TerminalPaneProps = {
  paneId: string;
  theme: Theme;
};

export const TerminalPane: React.FC<TerminalPaneProps> = ({ paneId, theme }) => {
  const workspacePath = useWorkspaceStore((s) => s.workspacePath);
  const focus = useWorkspaceStore((s) => s.focus);
  const terminalFont = useWorkspaceStore((s) => s.fonts.terminal);
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const ptyRef = useRef<IPty | null>(null);

  useEffect(() => {
    if (!termRef.current) return;
    termRef.current.options.theme = {
      background: theme.bg,
      foreground: theme.fg,
      cursor: theme.accent,
    };
    termRef.current.options.fontFamily = `"${terminalFont}", monospace`;
  }, [theme, terminalFont]);

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: `"${terminalFont}", "JetBrains Mono", monospace`,
      fontSize: 12,
      lineHeight: 1.35,
      theme: {
        background: theme.bg,
        foreground: theme.fg,
        cursor: theme.accent,
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    const cleanups: Array<() => void> = [];
    let destroyed = false;

    const spawnPty = async () => {
      try {
        const shell = await invoke<string>('default_shell');
        if (destroyed) return;

        const pty = spawn(shell, [], {
          cols: term.cols,
          rows: term.rows,
          cwd: workspacePath ?? undefined,
          env: { TERM: 'xterm-256color' },
        });

        ptyRef.current = pty;

        const outputDispose = pty.onData((data) => {
          // Tauri IPC serializes Vec<u8> as number[] (JSON array of bytes).
          // Convert to Uint8Array then decode to string for xterm.
          const bytes = data instanceof Uint8Array
            ? data
            : Array.isArray(data)
              ? new Uint8Array(data as number[])
              : new TextEncoder().encode(String(data));
          term.write(new TextDecoder().decode(bytes));
        });

        const exitDispose = pty.onExit(({ exitCode }) => {
          term.write(`\r\n[process exited with code ${exitCode}]\r\n`);
        });

        const inputDispose = term.onData((data) => {
          pty.write(data);
        });

        cleanups.push(
          () => outputDispose.dispose(),
          () => exitDispose.dispose(),
          () => inputDispose.dispose(),
        );
      } catch (err) {
        term.write(`\r\nFailed to start terminal: ${String(err)}\r\n`);
      }
    };

    spawnPty();

    const resizeObserver = new ResizeObserver(() => {
      if (!fitAddonRef.current || !termRef.current) return;
      fitAddonRef.current.fit();
      if (ptyRef.current) {
        ptyRef.current.resize(termRef.current.cols, termRef.current.rows);
      }
    });
    resizeObserver.observe(containerRef.current);

    cleanups.push(() => resizeObserver.disconnect());

    return () => {
      destroyed = true;
      cleanups.forEach((fn) => fn());
      if (ptyRef.current) {
        try {
          ptyRef.current.kill();
        } catch {
          // ignore cleanup kill errors
        }
      }
      ptyRef.current = null;
      fitAddonRef.current = null;
      term.dispose();
      termRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMouseDown = () => {
    // Claim focus in tile tree + focus xterm internal textarea
    // (ensures keystrokes go to pty, not WM)
    focus(paneId);
    setTimeout(() => termRef.current?.focus(), 0);
  };

  return (
    <div
      ref={containerRef}
      style={{ height: '100%', width: '100%' }}
      onMouseDownCapture={handleMouseDown}
    />
  );
};
