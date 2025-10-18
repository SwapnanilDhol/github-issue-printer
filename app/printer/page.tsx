"use client";

import { useEffect, useRef } from "react";
import GitHubIssuePrinter from "./githubIssuePrinter";
import "./printer.css";

export default function PrinterPage() {
  const printerRef = useRef<GitHubIssuePrinter | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const instance = new GitHubIssuePrinter();
    printerRef.current = instance;

    return () => {
      instance.destroy();
      printerRef.current = null;
    };
  }, []);

  return (
    <div className="container">
      <main>
        <header>
          <div className="logo">
            <div className="logo-icon" aria-hidden>
              🎫
            </div>
          </div>
          <div className="header-text">
            <h1>GitHub Issue Printer</h1>
            <p>Print GitHub issues on your thermal printer</p>
          </div>
        </header>

        <div className="section">
          <h2>
            <span className="radio-indicator" aria-hidden />
            Printer Connection
          </h2>
          <div className="button-row">
            <button id="connectPrinter" className="btn btn-primary">
              Connect to Printer
            </button>
            <button id="testPrint" className="btn btn-secondary" disabled>
              Test Print
            </button>
            <button id="debugConnection" className="btn btn-outline" disabled>
              Debug Connection
            </button>
          </div>
        </div>

        <div className="section">
          <h2>GitHub Repository</h2>

          <div className="input-grid">
            <div className="input-group">
              <label htmlFor="repoInput">Repository (owner/repo)</label>
              <input
                type="text"
                id="repoInput"
                placeholder="e.g., facebook/react"
                required
              />
              <small>Format: owner/repository-name</small>
            </div>

            <div className="input-group">
              <label htmlFor="githubToken">
                GitHub Token (optional, for private repos)
              </label>
              <input
                type="password"
                id="githubToken"
                placeholder="ghp_xxxxxxxxxxxx"
              />
              <small>Personal access token for authentication</small>
            </div>

            <div className="input-group">
              <label htmlFor="pollInterval">Check Interval (seconds)</label>
              <input
                type="number"
                id="pollInterval"
                defaultValue={30}
                min={10}
                max={300}
              />
            </div>
          </div>

          <div className="monitoring-buttons">
            <button id="startMonitoring" className="btn btn-outline">
              Start Monitoring
            </button>
            <button
              id="stopMonitoring"
              className="btn btn-danger"
              disabled
            >
              Stop Monitoring
            </button>
          </div>
        </div>

        <div className="section">
          <h2>Activity Log</h2>
          <div id="activityLog" className="activity-log">
            <p className="no-activity">
              No activity yet. Connect printer and start monitoring to see logs.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
