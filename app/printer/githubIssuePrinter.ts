// Web Bluetooth API Types for Next.js compatibility
interface BluetoothDevice {
  readonly id: string;
  readonly name?: string;
  readonly gatt?: BluetoothRemoteGATTServer;
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
  removeEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}

interface BluetoothRemoteGATTServer {
  readonly connected: boolean;
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BluetoothRemoteGATTService>;
  getPrimaryServices(): Promise<BluetoothRemoteGATTService[]>;
}

interface BluetoothRemoteGATTService {
  readonly uuid: string;
  getCharacteristic(uuid: string): Promise<BluetoothRemoteGATTCharacteristic>;
  getCharacteristics(): Promise<BluetoothRemoteGATTCharacteristic[]>;
}

interface BluetoothRemoteGATTCharacteristic {
  readonly uuid: string;
  readonly properties: BluetoothCharacteristicProperties;
  writeValue(value: BufferSource): Promise<void>;
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
  readValue(): Promise<DataView>;
}

interface BluetoothCharacteristicProperties {
  readonly broadcast: boolean;
  readonly read: boolean;
  readonly writeWithoutResponse: boolean;
  readonly write: boolean;
  readonly notify: boolean;
  readonly indicate: boolean;
  readonly authenticatedSignedWrites: boolean;
  readonly reliableWrite: boolean;
  readonly writableAuxiliaries: boolean;
}

type Nullable<T> = T | null;

export default class GitHubIssuePrinter {
  private isMonitoring = false;
  private printerDevice: Nullable<BluetoothDevice> = null;
  private printerService: Nullable<BluetoothRemoteGATTService> = null;
  private printerCharacteristic: Nullable<BluetoothRemoteGATTCharacteristic> =
    null;
  private lastIssueNumber: Nullable<number> = null;
  private issuesPrinted = 0;
  private pollInterval: Nullable<ReturnType<typeof setInterval>> = null;
  private monitoringStartedAt: Nullable<Date> = null;
  private readonly writeDelayMs = 12;
  private issueStream: Nullable<EventSource> = null;
  private issueStreamCleanup: Nullable<() => void> = null;

  private repoInput!: HTMLInputElement;
  private githubTokenInput!: HTMLInputElement;
  private pollIntervalInput!: HTMLInputElement;
  private startMonitoringBtn!: HTMLButtonElement;
  private stopMonitoringBtn!: HTMLButtonElement;
  private connectPrinterBtn!: HTMLButtonElement;
  private testPrintBtn!: HTMLButtonElement;
  private debugConnectionBtn!: HTMLButtonElement;
  private activityLog!: HTMLDivElement;

  constructor() {
    this.initializeElements();
    this.bindEvents();

    if (!navigator.bluetooth) {
      this.connectPrinterBtn.disabled = true;
      this.testPrintBtn.disabled = true;
      this.debugConnectionBtn.disabled = true;
      this.activityLog.innerHTML =
        '<p class="no-activity" style="color: #e53e3e;">Web Bluetooth is not supported in this browser. Please use Chrome, Edge, or Opera.</p>';
    }
  }

  destroy() {
    if (this.isMonitoring) {
      this.stopMonitoring();
    }

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }

    this.closeIssueStream();

    const gatt = this.printerDevice?.gatt;
    if (gatt?.connected) {
      gatt.disconnect();
    }
  }

  private getElement<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) {
      throw new Error(`Element with id "${id}" not found in the DOM.`);
    }
    return element as T;
  }

  private initializeElements() {
    this.repoInput = this.getElement<HTMLInputElement>("repoInput");
    this.githubTokenInput = this.getElement<HTMLInputElement>("githubToken");
    this.pollIntervalInput =
      this.getElement<HTMLInputElement>("pollInterval");
    this.startMonitoringBtn =
      this.getElement<HTMLButtonElement>("startMonitoring");
    this.stopMonitoringBtn =
      this.getElement<HTMLButtonElement>("stopMonitoring");
    this.connectPrinterBtn =
      this.getElement<HTMLButtonElement>("connectPrinter");
    this.testPrintBtn = this.getElement<HTMLButtonElement>("testPrint");
    this.debugConnectionBtn =
      this.getElement<HTMLButtonElement>("debugConnection");
    this.activityLog = this.getElement<HTMLDivElement>("activityLog");
  }

  private bindEvents() {
    this.startMonitoringBtn.addEventListener("click", () =>
      this.startMonitoring()
    );
    this.stopMonitoringBtn.addEventListener("click", () =>
      this.stopMonitoring()
    );
    this.connectPrinterBtn.addEventListener("click", () =>
      this.connectPrinter()
    );
    this.testPrintBtn.addEventListener("click", () => this.printTestTicket());
    this.debugConnectionBtn.addEventListener("click", () =>
      this.debugConnection()
    );
  }

  private async connectPrinter() {
    try {
      this.logActivity("Connecting to printer...", "info");

      this.printerDevice = await navigator.bluetooth.requestDevice({
        filters: [
          { namePrefix: "Seznik" },
          { namePrefix: "SEZNIK" },
          { namePrefix: "seznik" },
          { namePrefix: "POS" },
          { namePrefix: "Printer" }
        ],
        optionalServices: [
          "0000180a-0000-1000-8000-00805f9b34fb",
          "00001101-0000-1000-8000-00805f9b34fb",
          "0000ffe0-0000-1000-8000-00805f9b34fb",
          "0000ff00-0000-1000-8000-00805f9b34fb"
        ]
      });

      const server = await this.printerDevice.gatt!.connect();
      this.logActivity("Connected to device, discovering services...", "info");

      const services = await server.getPrimaryServices();
      this.logActivity(`Found ${services.length} services`, "info");

      const printerServiceUuids = [
        "00001101-0000-1000-8000-00805f9b34fb",
        "0000ffe0-0000-1000-8000-00805f9b34fb",
        "0000ff00-0000-1000-8000-00805f9b34fb",
        "0000180a-0000-1000-8000-00805f9b34fb"
      ];

      for (const uuid of printerServiceUuids) {
        try {
          this.printerService = await server.getPrimaryService(uuid);
          this.logActivity(`Using service: ${uuid}`, "info");
          break;
        } catch (error) {
          console.log("Service not found:", uuid, error);
        }
      }

      if (!this.printerService) {
        this.printerService = services[0];
        this.logActivity(
          `Using fallback service: ${this.printerService.uuid}`,
          "info"
        );
      }

      const characteristics = await this.printerService.getCharacteristics();
      this.logActivity(
        `Found ${characteristics.length} characteristics`,
        "info"
      );

      this.logActivity("=== All Characteristics ===", "info");
      characteristics.forEach((char, index) => {
        this.logActivity(
          `${index + 1}. ${char.uuid} - Properties: ${JSON.stringify(
            char.properties
          )}`,
          "info"
        );
      });
      this.logActivity("=== End Characteristics ===", "info");

      const writeCharacteristicUuids = [
        "0000ffe1-0000-1000-8000-00805f9b34fb",
        "0000ff01-0000-1000-8000-00805f9b34fb",
        "00001101-0000-1000-8000-00805f9b34fb"
      ];

      this.printerCharacteristic = characteristics.find(
        (c) => c.properties.write || c.properties.writeWithoutResponse
      ) as Nullable<BluetoothRemoteGATTCharacteristic>;

      if (!this.printerCharacteristic) {
        for (const uuid of writeCharacteristicUuids) {
          this.printerCharacteristic = characteristics.find(
            (c) => c.uuid === uuid
          ) as Nullable<BluetoothRemoteGATTCharacteristic>;
          if (this.printerCharacteristic) {
            this.logActivity(`Using characteristic by UUID: ${uuid}`, "info");
            break;
          }
        }
      }

      if (!this.printerCharacteristic) {
        this.printerCharacteristic = characteristics[0];
        this.logActivity(
          `Using first available characteristic: ${this.printerCharacteristic.uuid}`,
          "info"
        );
      }

      try {
        const testData = new TextEncoder().encode(" ");
        const props = this.printerCharacteristic.properties;

        if (props.writeWithoutResponse) {
          await this.printerCharacteristic.writeValueWithoutResponse(testData);
        } else if (props.write) {
          await this.printerCharacteristic.writeValue(testData);
        } else {
          try {
            await this.printerCharacteristic.writeValueWithoutResponse(
              testData
            );
          } catch {
            await this.printerCharacteristic.writeValue(testData);
          }
        }

        this.logActivity("Characteristic write test successful", "success");
      } catch (testError: unknown) {
        const error = testError as Error;
        console.log("Characteristic test failed:", error);
        this.logActivity(
          `Characteristic test failed: ${error.message}`,
          "error"
        );
      }

      this.printerDevice.addEventListener("gattserverdisconnected", () => {
        this.handlePrinterDisconnection();
      });

      this.connectPrinterBtn.disabled = true;
      this.testPrintBtn.disabled = false;
      this.debugConnectionBtn.disabled = false;

      const printerName = this.printerDevice.name || "Seznik Printer";
      this.logActivity(`Connected to ${printerName}`, "success");
    } catch (error: unknown) {
      const err = error as Error;
      console.error("Failed to connect to printer:", err);
      this.logActivity(`Connection failed: ${err.message}`, "error");
    }
  }

  private handlePrinterDisconnection() {
    this.printerDevice = null;
    this.printerService = null;
    this.printerCharacteristic = null;
    this.connectPrinterBtn.disabled = false;
    this.testPrintBtn.disabled = true;
    this.debugConnectionBtn.disabled = true;
    this.logActivity("Printer disconnected", "error");
  }

  private async disconnectPrinter() {
    const gatt = this.printerDevice?.gatt;
    if (gatt?.connected) {
      gatt.disconnect();
    }
    this.handlePrinterDisconnection();
  }

  private logActivity(message: string, type: "info" | "success" | "error") {
    const time = new Date().toLocaleTimeString();
    const logEntry = document.createElement("div");
    logEntry.className = "activity-entry";

    logEntry.innerHTML = `
      <span class="activity-time">${time}</span>
      <span class="activity-message activity-${type}">${message}</span>
    `;

    const noActivity = this.activityLog.querySelector(".no-activity");
    if (noActivity) {
      noActivity.remove();
    }

    this.activityLog.insertBefore(logEntry, this.activityLog.firstChild);

    const entries = this.activityLog.querySelectorAll(".activity-entry");
    if (entries.length > 50) {
      entries[entries.length - 1].remove();
    }

    this.activityLog.scrollTop = 0;
  }

  private async startMonitoring() {
    const repoValue = this.repoInput.value.trim();

    if (!repoValue) {
      alert("Please enter a repository in the format 'owner/repo'");
      return;
    }

    const parts = repoValue.split("/");
    if (parts.length !== 2) {
      alert(
        "Please enter repository in the format 'owner/repo' (e.g., facebook/react)"
      );
      return;
    }

    const [owner, repo] = parts;

    this.isMonitoring = true;
    this.monitoringStartedAt = new Date();
    this.lastIssueNumber = null;
    this.startMonitoringBtn.disabled = true;
    this.stopMonitoringBtn.disabled = false;

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }

    this.logActivity(`Started monitoring ${owner}/${repo}`, "success");

    await this.fetchAndProcessIssues(owner, repo);

    const usingStream = this.openIssueStream(owner, repo);

    if (!usingStream) {
      this.startPolling(owner, repo);
    }
  }

  private startPolling(owner: string, repo: string) {
    if (!this.isMonitoring) {
      return;
    }

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }

    const intervalSeconds = parseInt(this.pollIntervalInput.value, 10);
    const interval = Number.isFinite(intervalSeconds)
      ? Math.max(intervalSeconds, 1)
      : 30;

    this.pollInterval = setInterval(() => {
      if (this.isMonitoring) {
        this.fetchAndProcessIssues(owner, repo);
      }
    }, interval * 1000);

    this.logActivity(
      `Fallback polling active — checking every ${interval} second(s)`,
      "info"
    );
  }

  private stopMonitoring() {
    this.isMonitoring = false;
    this.startMonitoringBtn.disabled = false;
    this.stopMonitoringBtn.disabled = true;
    this.monitoringStartedAt = null;

    this.logActivity("Stopped monitoring", "info");

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }

    this.closeIssueStream();
  }

  private async fetchAndProcessIssues(owner: string, repo: string) {
    try {
      const token = this.githubTokenInput.value.trim();
      const headers: Record<string, string> = {
        Accept: "application/vnd.github.v3+json"
      };

      if (token) {
        headers.Authorization = `token ${token}`;
      }

      const response = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/issues?state=open&sort=created&direction=desc&per_page=10`,
        { headers }
      );

      if (!response.ok) {
        throw new Error(
          `GitHub API error: ${response.status} ${response.statusText}`
        );
      }

      const issues = (await response.json()) as Array<Record<string, any>>;

      const actualIssues = issues.filter((issue) => !issue.pull_request);

      if (this.monitoringStartedAt && this.lastIssueNumber === null) {
        const baselineIssues = actualIssues.filter(
          (issue) =>
            new Date(issue.created_at) <= (this.monitoringStartedAt as Date)
        );
        if (baselineIssues.length > 0) {
          this.lastIssueNumber = Math.max(
            ...baselineIssues.map((issue) => issue.number as number)
          );
        } else {
          this.lastIssueNumber = 0;
        }
      }

      const newIssues = actualIssues.filter(
        (issue) =>
          this.monitoringStartedAt &&
          new Date(issue.created_at) > (this.monitoringStartedAt as Date) &&
          (this.lastIssueNumber === null ||
            issue.number > (this.lastIssueNumber as number))
      );

      if (newIssues.length > 0) {
        const highestNewNumber = Math.max(
          ...newIssues.map((issue) => issue.number as number)
        );
        this.lastIssueNumber =
          this.lastIssueNumber === null
            ? highestNewNumber
            : Math.max(this.lastIssueNumber, highestNewNumber);
      }

      for (const issue of newIssues) {
        await this.printIssue(issue);
        this.logActivity(
          `Printed issue #${issue.number}: ${issue.title}`,
          "success"
        );
        this.issuesPrinted += 1;
      }

      if (newIssues.length > 0) {
        this.logActivity(`Found ${newIssues.length} new issue(s)`, "info");
      }
    } catch (error: unknown) {
      const err = error as Error;
      console.error("Error fetching issues:", err);
      this.logActivity(`Error fetching issues: ${err.message}`, "error");
    }
  }

  private openIssueStream(owner: string, repo: string) {
    if (typeof window === "undefined" || typeof window.EventSource === "undefined") {
      return false;
    }

    this.closeIssueStream();

    const streamUrl = `/api/issue-stream?repo=${encodeURIComponent(
      `${owner}/${repo}`
    )}`;

    try {
      const source = new EventSource(streamUrl);

      const handleReady = () => {
        this.logActivity("Live GitHub webhook stream connected", "success");
      };

      const handleIssue = async (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          await this.handleStreamingIssue(data);
        } catch (err) {
          console.error("Failed to process streaming issue:", err);
        }
      };

      const handleError = () => {
        if (!this.isMonitoring) {
          return;
        }

        this.logActivity(
          "Issue stream disconnected, switching to polling",
          "error"
        );
        this.closeIssueStream();
        this.startPolling(owner, repo);
      };

      source.addEventListener("ready", handleReady as EventListener);
      source.addEventListener("issue", handleIssue as (event: MessageEvent) => void);
      source.addEventListener("error", handleError as EventListener);

      this.issueStreamCleanup = () => {
        source.removeEventListener("ready", handleReady as EventListener);
        source.removeEventListener("issue", handleIssue as (event: MessageEvent) => void);
        source.removeEventListener("error", handleError as EventListener);
      };

      this.issueStream = source;
      return true;
    } catch (error) {
      console.error("Failed to open issue stream:", error);
      this.logActivity("Unable to open GitHub issue stream", "error");
      this.closeIssueStream();
      return false;
    }
  }

  private closeIssueStream() {
    if (this.issueStreamCleanup) {
      try {
        this.issueStreamCleanup();
      } catch (error) {
        console.error("Failed to clean up issue stream:", error);
      }
    }

    if (this.issueStream) {
      this.issueStream.close();
    }

    this.issueStream = null;
    this.issueStreamCleanup = null;
  }

  private async handleStreamingIssue(issue: Record<string, any>) {
    if (!this.isMonitoring) {
      return;
    }

    if (!issue) {
      return;
    }

    const createdAt = new Date(issue.created_at ?? Date.now());
    if (this.monitoringStartedAt && createdAt <= this.monitoringStartedAt) {
      return;
    }

    if (this.lastIssueNumber !== null && issue.number <= this.lastIssueNumber) {
      return;
    }

    this.lastIssueNumber =
      this.lastIssueNumber === null
        ? issue.number
        : Math.max(this.lastIssueNumber, issue.number);

    await this.printIssue(issue);
    this.logActivity(
      `Printed issue #${issue.number}: ${issue.title}`,
      "success"
    );
    this.issuesPrinted += 1;
  }

  private async printIssue(issue: Record<string, any>) {
    if (!this.printerCharacteristic) {
      console.log("No printer connected, skipping print");
      return;
    }

    try {
      const ticket = this.formatIssueAsTicket(issue);
      await this.sendToPrinter(ticket);
      console.log(`Printed issue #${issue.number}: ${issue.title}`);
    } catch (error: unknown) {
      const err = error as Error;
      console.error("Error printing issue:", err);
    }
  }

  private formatIssueAsTicket(issue: Record<string, any>) {
    const lines: string[] = [];
    const ESC = "\x1B";
    const GS = "\x1D";

    lines.push(ESC + "@");
    lines.push(ESC + "a" + "\x01");
    lines.push("\n");

    lines.push(ESC + "!" + "\x30");
    lines.push("GITHUB ISSUE TICKET");
    lines.push("\n\n");

    lines.push(ESC + "!" + "\x00");
    lines.push(ESC + "a" + "\x00");

    lines.push("================================");
    lines.push("\n");

    lines.push(ESC + "!" + "\x08");
    lines.push(`Issue #${issue.number}`);
    lines.push("\n");

    lines.push(ESC + "!" + "\x00");

    lines.push(ESC + "!" + "\x20");
    const wrappedTitle = this.wrapText(issue.title ?? "Untitled issue", 16);
    wrappedTitle.forEach((titleLine) => {
      lines.push(titleLine);
      lines.push("\n");
    });

    lines.push(ESC + "!" + "\x00");

    lines.push("--------------------------------");
    lines.push("\n");

    lines.push(`Author: ${issue.user?.login ?? "Unknown"}`);
    lines.push("\n");
    lines.push(
      `Created: ${new Date(issue.created_at ?? Date.now()).toLocaleString()}`
    );
    lines.push("\n");

    if (Array.isArray(issue.labels) && issue.labels.length > 0) {
      lines.push(
        `Labels: ${issue.labels.map((label: any) => label.name).join(", ")}`
      );
      lines.push("\n");
    }

    lines.push("--------------------------------");
    lines.push("\n");

    const description = (issue.body as string) || "No description provided";
    const truncatedDescription =
      description.length > 200
        ? `${description.substring(0, 200)}...`
        : description;

    lines.push("Description:");
    lines.push("\n");
    const wrappedDescription = this.wrapText(truncatedDescription, 28);
    wrappedDescription.forEach((descriptionLine) => {
      lines.push(descriptionLine);
      lines.push("\n");
    });

    lines.push("================================");
    lines.push("\n\n");

    lines.push(ESC + "a" + "\x01");
    lines.push(`Printed: ${new Date().toLocaleString()}`);
    lines.push("\n");

    const repoUrl = (issue.repository_url as string | undefined) ?? "";
    const repoPath = repoUrl
      ? repoUrl.split("/").slice(-2).join("/")
      : ((issue.repository_path as string | undefined) ?? "");
    lines.push(`github.com/${repoPath || "unknown"}`);
    lines.push("\n\n");

    lines.push("\n\n\n\n\n\n\n\n");
    lines.push(GS + "V" + "\x00");
    lines.push("\n\n");

    return lines.join("");
  }

  private wrapText(text: string, maxLength: number) {
    const normalizedLines = text.replace(/\r\n/g, "\n").split("\n");
    const wrapped: string[] = [];

    for (const rawLine of normalizedLines) {
      const words = rawLine.split(" ").filter((word) => word.length > 0);

      if (words.length === 0) {
        wrapped.push("");
        continue;
      }

      let currentLine = "";

      for (const word of words) {
        const candidate = currentLine ? `${currentLine} ${word}` : word;

        if (candidate.length <= maxLength) {
          currentLine = candidate;
          continue;
        }

        if (currentLine) {
          wrapped.push(currentLine);
        }

        if (word.length > maxLength) {
          const wordChunks =
            word.match(new RegExp(`.{1,${maxLength}}`, "g")) || [word];
          wrapped.push(...wordChunks.slice(0, -1));
          currentLine = wordChunks[wordChunks.length - 1];
        } else {
          currentLine = word;
        }
      }

      if (currentLine) {
        wrapped.push(currentLine);
      }
    }

    return wrapped.length > 0 ? wrapped : [""];
  }

  private async sendToPrinter(data: string) {
    if (!this.printerCharacteristic) {
      throw new Error("No printer connected");
    }

    const encoder = new TextEncoder();
    const dataArray = encoder.encode(data);

    const chunkSize = this.printerCharacteristic.properties.writeWithoutResponse
      ? 40
      : 20;
    for (let i = 0; i < dataArray.length; i += chunkSize) {
      const chunk = dataArray.slice(i, i + chunkSize);

      try {
        const props = this.printerCharacteristic.properties;

        if (props.writeWithoutResponse) {
          await this.printerCharacteristic.writeValueWithoutResponse(chunk);
        } else if (props.write) {
          await this.printerCharacteristic.writeValue(chunk);
        } else {
          try {
            await this.printerCharacteristic.writeValueWithoutResponse(chunk);
          } catch {
            await this.printerCharacteristic.writeValue(chunk);
          }
        }

        await new Promise((resolve) => setTimeout(resolve, this.writeDelayMs));
      } catch (error: any) {
        console.error(`Failed to send chunk ${i}-${i + chunkSize}:`, error);
        this.logActivity(`Write error: ${error.message}`, "error");

        if (
          typeof error.message === "string" &&
          (error.message.includes("not permitted") ||
            error.message.includes("GATT"))
        ) {
          this.logActivity(
            "GATT permission error, attempting to reconnect...",
            "error"
          );
          throw new Error(`GATT permission error: ${error.message}`);
        }

        throw error;
      }
    }
  }

  private async printTestTicket() {
    if (!this.printerCharacteristic) {
      alert("Please connect to printer first");
      return;
    }

    try {
      this.logActivity("Starting test print...", "info");
      const testTicket = this.formatTestTicket();
      await this.sendToPrinter(testTicket);
      this.logActivity("Test ticket printed successfully", "success");
    } catch (error: any) {
      this.logActivity(`Test print failed: ${error.message}`, "error");

      if (typeof error.message === "string") {
        if (error.message.includes("not permitted")) {
          this.logActivity(
            "Troubleshooting: Try disconnecting and reconnecting the printer",
            "info"
          );
          this.logActivity("Make sure the printer is in pairing mode", "info");
        } else if (error.message.includes("GATT")) {
          this.logActivity(
            "Troubleshooting: GATT error - try refreshing the page and reconnecting",
            "info"
          );
        }
      }
    }
  }

  private async debugConnection() {
    if (!this.printerDevice) {
      this.logActivity("No device connected", "error");
      return;
    }

    this.logActivity("=== Connection Debug Info ===", "info");
    this.logActivity(`Device: ${this.printerDevice.name || "Unknown"}`, "info");
    const gatt = this.printerDevice.gatt;
    this.logActivity(`Connected: ${gatt?.connected ?? false}`, "info");

    if (this.printerService) {
      this.logActivity(`Service: ${this.printerService.uuid}`, "info");
    }

    if (this.printerCharacteristic) {
      this.logActivity(
        `Characteristic: ${this.printerCharacteristic.uuid}`,
        "info"
      );
      this.logActivity(
        `Properties: ${JSON.stringify(
          this.printerCharacteristic.properties
        )}`,
        "info"
      );
    }
    this.logActivity("=== End Debug Info ===", "info");
  }

  private formatTestTicket() {
    const ESC = "\x1B";
    const GS = "\x1D";

    const lines: string[] = [];

    lines.push(ESC + "@");
    lines.push(ESC + "a" + "\x01");
    lines.push("\n");
    lines.push(ESC + "!" + "\x30");
    lines.push("TEST TICKET");
    lines.push("\n\n");

    lines.push(ESC + "!" + "\x00");
    lines.push(ESC + "a" + "\x00");

    lines.push("================================");
    lines.push("\n");
    lines.push("GitHub Issue Printer");
    lines.push("\n");
    lines.push("Test Ticket");
    lines.push("\n");
    lines.push("If you can read this,");
    lines.push("\n");
    lines.push("your printer is working!");
    lines.push("\n");
    lines.push("================================");
    lines.push("\n\n");

    lines.push(ESC + "a" + "\x01");
    lines.push(`Printed: ${new Date().toLocaleString()}`);
    lines.push("\n\n");

    lines.push("\n\n\n\n\n\n\n\n");
    lines.push(GS + "V" + "\x00");
    lines.push("\n\n");

    return lines.join("");
  }
}
