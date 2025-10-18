class GitHubIssuePrinter {
  constructor() {
    this.isMonitoring = false;
    this.printerDevice = null;
    this.printerService = null;
    this.printerCharacteristic = null;
    this.lastIssueNumber = null;
    this.issuesPrinted = 0;
    this.pollInterval = null;
    this.monitoringStartedAt = null;

    this.initializeElements();
    this.bindEvents();
    this.updateStatus();
  }

  initializeElements() {
    // Form elements
    this.repoInput = document.getElementById("repoInput");
    this.githubTokenInput = document.getElementById("githubToken");
    this.pollIntervalInput = document.getElementById("pollInterval");

    // Buttons
    this.startMonitoringBtn = document.getElementById("startMonitoring");
    this.stopMonitoringBtn = document.getElementById("stopMonitoring");
    this.connectPrinterBtn = document.getElementById("connectPrinter");
    this.testPrintBtn = document.getElementById("testPrint");
    this.debugConnectionBtn = document.getElementById("debugConnection");

    // Activity log
    this.activityLog = document.getElementById("activityLog");
  }

  bindEvents() {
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

  async connectPrinter() {
    try {
      this.logActivity("Connecting to printer...", "info");

      // Request Bluetooth device with more comprehensive service discovery
      this.printerDevice = await navigator.bluetooth.requestDevice({
        filters: [
          { namePrefix: "Seznik" },
          { namePrefix: "SEZNIK" },
          { namePrefix: "seznik" },
          { namePrefix: "POS" },
          { namePrefix: "Printer" },
        ],
        optionalServices: [
          "0000180a-0000-1000-8000-00805f9b34fb", // Device Information Service
          "00001101-0000-1000-8000-00805f9b34fb", // Serial Port Profile
          "0000ffe0-0000-1000-8000-00805f9b34fb", // Common thermal printer service
          "0000ff00-0000-1000-8000-00805f9b34fb", // Another common service
        ],
      });

      // Connect to the device
      const server = await this.printerDevice.gatt.connect();
      this.logActivity("Connected to device, discovering services...", "info");

      // Try to find the printer service
      // Most thermal printers use a generic serial service
      const services = await server.getPrimaryServices();
      console.log(
        "Available services:",
        services.map((s) => s.uuid)
      );
      this.logActivity(`Found ${services.length} services`, "info");

      // Look for common thermal printer service UUIDs
      const printerServiceUuids = [
        "00001101-0000-1000-8000-00805f9b34fb", // Serial Port Profile
        "0000ffe0-0000-1000-8000-00805f9b34fb", // Common thermal printer service
        "0000ff00-0000-1000-8000-00805f9b34fb", // Another common service
        "0000180a-0000-1000-8000-00805f9b34fb", // Device Information Service
      ];

      for (const uuid of printerServiceUuids) {
        try {
          this.printerService = await server.getPrimaryService(uuid);
          console.log("Found printer service:", uuid);
          this.logActivity(`Using service: ${uuid}`, "info");
          break;
        } catch (e) {
          console.log("Service not found:", uuid);
        }
      }

      if (!this.printerService) {
        // If no specific service found, try the first available service
        this.printerService = services[0];
        console.log("Using first available service:", this.printerService.uuid);
        this.logActivity(
          `Using fallback service: ${this.printerService.uuid}`,
          "info"
        );
      }

      // Get characteristics
      const characteristics = await this.printerService.getCharacteristics();
      console.log(
        "Available characteristics:",
        characteristics.map((c) => c.uuid)
      );
      this.logActivity(
        `Found ${characteristics.length} characteristics`,
        "info"
      );

      // Log all characteristics and their properties for debugging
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

      // Look for write characteristic with better error handling
      const writeCharacteristicUuids = [
        "0000ffe1-0000-1000-8000-00805f9b34fb", // Common write characteristic
        "0000ff01-0000-1000-8000-00805f9b34fb", // Another common write characteristic
        "00001101-0000-1000-8000-00805f9b34fb", // Serial write characteristic
      ];

      // First, try to find characteristics with actual write properties
      this.printerCharacteristic = characteristics.find(
        (c) => c.properties.write || c.properties.writeWithoutResponse
      );

      if (this.printerCharacteristic) {
        console.log(
          "Found characteristic with write properties:",
          this.printerCharacteristic.uuid
        );
        this.logActivity(
          `Using writeable characteristic: ${this.printerCharacteristic.uuid}`,
          "info"
        );
        this.logActivity(
          `Properties: ${JSON.stringify(
            this.printerCharacteristic.properties
          )}`,
          "info"
        );
      } else {
        // If no characteristic has write properties, try the common UUIDs anyway
        for (const uuid of writeCharacteristicUuids) {
          this.printerCharacteristic = characteristics.find(
            (c) => c.uuid === uuid
          );
          if (this.printerCharacteristic) {
            console.log("Found characteristic by UUID:", uuid);
            this.logActivity(`Using characteristic by UUID: ${uuid}`, "info");
            this.logActivity(
              `Properties: ${JSON.stringify(
                this.printerCharacteristic.properties
              )}`,
              "info"
            );
            break;
          }
        }
      }

      if (!this.printerCharacteristic) {
        // Last resort: use the first characteristic
        this.printerCharacteristic = characteristics[0];
        this.logActivity(
          `Using first available characteristic: ${this.printerCharacteristic.uuid}`,
          "info"
        );
        this.logActivity(
          `Properties: ${JSON.stringify(
            this.printerCharacteristic.properties
          )}`,
          "info"
        );
      }

      // Test the characteristic to ensure it's accessible
      try {
        // Try a small test write to verify permissions
        const testData = new TextEncoder().encode(" ");

        if (this.printerCharacteristic.properties.writeWithoutResponse) {
          await this.printerCharacteristic.writeValueWithoutResponse(testData);
        } else if (this.printerCharacteristic.properties.write) {
          await this.printerCharacteristic.writeValue(testData);
        } else {
          // Try fallback methods even without explicit properties
          try {
            await this.printerCharacteristic.writeValueWithoutResponse(
              testData
            );
          } catch (fallbackError) {
            await this.printerCharacteristic.writeValue(testData);
          }
        }

        this.logActivity("Characteristic write test successful", "success");
      } catch (testError) {
        console.log("Characteristic test failed:", testError);
        this.logActivity(
          `Characteristic test failed: ${testError.message}`,
          "error"
        );
        // Continue anyway, might work for actual printing
      }

      // Listen for disconnection
      this.printerDevice.addEventListener("gattserverdisconnected", () => {
        this.handlePrinterDisconnection();
      });

      this.connectPrinterBtn.disabled = true;
      this.testPrintBtn.disabled = false;
      this.debugConnectionBtn.disabled = false;

      const printerName = this.printerDevice.name || "Seznik Printer";
      this.logActivity(`Connected to ${printerName}`, "success");
    } catch (error) {
      console.error("Failed to connect to printer:", error);
      this.logActivity(`Connection failed: ${error.message}`, "error");
    }
  }

  handlePrinterDisconnection() {
    this.printerDevice = null;
    this.printerService = null;
    this.printerCharacteristic = null;
    this.connectPrinterBtn.disabled = false;
    this.testPrintBtn.disabled = true;
    this.debugConnectionBtn.disabled = true;
    this.logActivity("Printer disconnected", "error");
  }

  async disconnectPrinter() {
    if (this.printerDevice && this.printerDevice.gatt.connected) {
      this.printerDevice.gatt.disconnect();
    }
    this.handlePrinterDisconnection();
  }

  logActivity(message, type = "info") {
    const time = new Date().toLocaleTimeString();
    const logEntry = document.createElement("div");
    logEntry.className = "activity-entry";

    logEntry.innerHTML = `
      <span class="activity-time">${time}</span>
      <span class="activity-message activity-${type}">${message}</span>
    `;

    // Remove "no activity" message if it exists
    const noActivity = this.activityLog.querySelector(".no-activity");
    if (noActivity) {
      noActivity.remove();
    }

    // Add new entry at the top
    this.activityLog.insertBefore(logEntry, this.activityLog.firstChild);

    // Keep only last 50 entries
    const entries = this.activityLog.querySelectorAll(".activity-entry");
    if (entries.length > 50) {
      entries[entries.length - 1].remove();
    }

    // Auto-scroll to top
    this.activityLog.scrollTop = 0;
  }

  async startMonitoring() {
    const repoValue = this.repoInput.value.trim();

    if (!repoValue) {
      alert("Please enter a repository in the format 'owner/repo'");
      return;
    }

    // Parse owner/repo from input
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

    this.logActivity(`Started monitoring ${owner}/${repo}`, "success");

    // Get initial issues to set baseline
    await this.fetchAndProcessIssues(owner, repo);

    // Start polling
    const interval = parseInt(this.pollIntervalInput.value) * 1000;
    this.pollInterval = setInterval(() => {
      this.fetchAndProcessIssues(owner, repo);
    }, interval);
  }

  stopMonitoring() {
    this.isMonitoring = false;
    this.startMonitoringBtn.disabled = false;
    this.stopMonitoringBtn.disabled = true;
    this.monitoringStartedAt = null;

    this.logActivity("Stopped monitoring", "info");

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  async fetchAndProcessIssues(owner, repo) {
    try {
      const token = this.githubTokenInput.value.trim();
      const headers = {
        Accept: "application/vnd.github.v3+json",
      };

      if (token) {
        headers["Authorization"] = `token ${token}`;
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

      const issues = await response.json();

      // Filter out pull requests (GitHub API returns both issues and PRs)
      const actualIssues = issues.filter((issue) => !issue.pull_request);

      // Establish a baseline of existing issues the first time we fetch after starting monitoring
      if (this.monitoringStartedAt && this.lastIssueNumber === null) {
        const baselineIssues = actualIssues.filter(
          (issue) => new Date(issue.created_at) <= this.monitoringStartedAt
        );
        if (baselineIssues.length > 0) {
          this.lastIssueNumber = Math.max(
            ...baselineIssues.map((issue) => issue.number)
          );
        } else {
          this.lastIssueNumber = 0;
        }
      }

      // Find new issues
      const newIssues = actualIssues.filter(
        (issue) =>
          this.monitoringStartedAt &&
          new Date(issue.created_at) > this.monitoringStartedAt &&
          (this.lastIssueNumber === null ||
            issue.number > this.lastIssueNumber)
      );

      // Update last issue number
      if (newIssues.length > 0) {
        const highestNewNumber = Math.max(
          ...(newIssues.map((issue) => issue.number))
        );
        this.lastIssueNumber =
          this.lastIssueNumber === null
            ? highestNewNumber
            : Math.max(this.lastIssueNumber, highestNewNumber);
      }

      // Print new issues
      for (const issue of newIssues) {
        await this.printIssue(issue);
        this.logActivity(
          `Printed issue #${issue.number}: ${issue.title}`,
          "success"
        );
      }

      if (newIssues.length > 0) {
        this.logActivity(`Found ${newIssues.length} new issue(s)`, "info");
      }
    } catch (error) {
      console.error("Error fetching issues:", error);
      this.logActivity(`Error fetching issues: ${error.message}`, "error");
    }
  }

  async printIssue(issue) {
    if (!this.printerCharacteristic) {
      console.log("No printer connected, skipping print");
      return;
    }

    try {
      const ticket = this.formatIssueAsTicket(issue);
      await this.sendToPrinter(ticket);
      console.log(`Printed issue #${issue.number}: ${issue.title}`);
    } catch (error) {
      console.error("Error printing issue:", error);
    }
  }

  formatIssueAsTicket(issue) {
    const lines = [];

    // ESC/POS commands for thermal printer
    const ESC = "\x1B";
    const GS = "\x1D";

    // Initialize printer
    lines.push(ESC + "@"); // Initialize

    // Center alignment
    lines.push(ESC + "a" + "\x01");
    lines.push("\n"); // Padding above title

    // Title
    lines.push(ESC + "!" + "\x30"); // Double height and width
    lines.push("GITHUB ISSUE TICKET");
    lines.push("\n\n"); // Padding below title

    // Reset formatting
    lines.push(ESC + "!" + "\x00");
    lines.push(ESC + "a" + "\x00"); // Left alignment

    // Separator line
    lines.push("================================");
    lines.push("\n");

    // Issue number
    lines.push(ESC + "!" + "\x08"); // Bold
    lines.push(`Issue #${issue.number}`);
    lines.push("\n");

    // Reset formatting
    lines.push(ESC + "!" + "\x00");

    // Title - with better wrapping for longer titles
    lines.push(ESC + "!" + "\x20"); // Double height
    const wrappedTitle = this.wrapText(issue.title, 16); // Shorter width to allow multi-line headers
    wrappedTitle.forEach((titleLine) => {
      lines.push(titleLine);
      lines.push("\n");
    });

    // Reset formatting
    lines.push(ESC + "!" + "\x00");

    // Separator
    lines.push("--------------------------------");
    lines.push("\n");

    // Author and date
    lines.push(`Author: ${issue.user.login}`);
    lines.push("\n");
    lines.push(`Created: ${new Date(issue.created_at).toLocaleString()}`);
    lines.push("\n");

    // Labels
    if (issue.labels && issue.labels.length > 0) {
      lines.push("Labels: " + issue.labels.map((l) => l.name).join(", "));
      lines.push("\n");
    }

    // Separator
    lines.push("--------------------------------");
    lines.push("\n");

    // Description (truncated and wrapped)
    const description = issue.body || "No description provided";
    const truncatedDescription =
      description.length > 200
        ? description.substring(0, 200) + "..."
        : description;

    lines.push("Description:");
    lines.push("\n");
    const wrappedDescription = this.wrapText(truncatedDescription, 28); // Shorter lines for thermal printer
    wrappedDescription.forEach((descriptionLine) => {
      lines.push(descriptionLine);
      lines.push("\n");
    });

    // Separator
    lines.push("================================");
    lines.push("\n\n"); // Extra spacing before footer

    // Footer
    lines.push(ESC + "a" + "\x01"); // Center alignment
    lines.push(`Printed: ${new Date().toLocaleString()}`);
    lines.push("\n");
    lines.push(
      "github.com/" + issue.repository_url.split("/").slice(-2).join("/")
    );
    lines.push("\n\n"); // Extra spacing after footer

    // Cut paper
    lines.push("\n\n\n\n\n\n\n\n"); // Feed paper out before cutting
    lines.push(GS + "V" + "\x00"); // Full cut

    // Trailing feed to ensure clean separation post-cut
    lines.push("\n\n");

    return lines.join("");
  }

  wrapText(text, maxLength) {
    const normalizedLines = text.replace(/\r\n/g, "\n").split("\n");
    const wrapped = [];

    for (const rawLine of normalizedLines) {
      const words = rawLine.split(" ").filter((word) => word.length > 0);

      if (words.length === 0) {
        wrapped.push("");
        continue;
      }

      let currentLine = "";

      for (const word of words) {
        const candidate = currentLine
          ? `${currentLine} ${word}`
          : word;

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

  async sendToPrinter(data) {
    if (!this.printerCharacteristic) {
      throw new Error("No printer connected");
    }

    // Convert string to Uint8Array
    const encoder = new TextEncoder();
    const dataArray = encoder.encode(data);

    // Send data in chunks if it's too large
    const chunkSize = 20; // Bluetooth characteristic write limit
    for (let i = 0; i < dataArray.length; i += chunkSize) {
      const chunk = dataArray.slice(i, i + chunkSize);

      try {
        // Try different write methods based on available properties
        if (this.printerCharacteristic.properties.writeWithoutResponse) {
          await this.printerCharacteristic.writeValueWithoutResponse(chunk);
        } else if (this.printerCharacteristic.properties.write) {
          await this.printerCharacteristic.writeValue(chunk);
        } else {
          // Some printers work even without explicit write properties
          // Try writeValueWithoutResponse as a fallback
          try {
            await this.printerCharacteristic.writeValueWithoutResponse(chunk);
          } catch (fallbackError) {
            // If that fails, try regular writeValue
            await this.printerCharacteristic.writeValue(chunk);
          }
        }

        // Small delay between chunks to prevent overwhelming the printer
        await new Promise((resolve) => setTimeout(resolve, 50));
      } catch (error) {
        console.error(`Failed to send chunk ${i}-${i + chunkSize}:`, error);
        this.logActivity(`Write error: ${error.message}`, "error");

        // If it's a permission error, try to reconnect
        if (
          error.message.includes("not permitted") ||
          error.message.includes("GATT")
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

  async printTestTicket() {
    if (!this.printerCharacteristic) {
      alert("Please connect to printer first");
      return;
    }

    try {
      this.logActivity("Starting test print...", "info");
      const testTicket = this.formatTestTicket();
      await this.sendToPrinter(testTicket);
      this.logActivity("Test ticket printed successfully", "success");
    } catch (error) {
      this.logActivity(`Test print failed: ${error.message}`, "error");

      // Provide specific troubleshooting advice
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

  // Debug method to help troubleshoot connection issues
  async debugConnection() {
    if (!this.printerDevice) {
      this.logActivity("No device connected", "error");
      return;
    }

    this.logActivity("=== Connection Debug Info ===", "info");
    this.logActivity(`Device: ${this.printerDevice.name || "Unknown"}`, "info");
    this.logActivity(`Connected: ${this.printerDevice.gatt.connected}`, "info");

    if (this.printerService) {
      this.logActivity(`Service: ${this.printerService.uuid}`, "info");
    }

    if (this.printerCharacteristic) {
      this.logActivity(
        `Characteristic: ${this.printerCharacteristic.uuid}`,
        "info"
      );
      this.logActivity(
        `Properties: ${JSON.stringify(this.printerCharacteristic.properties)}`,
        "info"
      );
    }
    this.logActivity("=== End Debug Info ===", "info");
  }

  formatTestTicket() {
    const ESC = "\x1B";
    const GS = "\x1D";

    const lines = [];

    lines.push(ESC + "@"); // Initialize
    lines.push(ESC + "a" + "\x01"); // Center alignment
    lines.push("\n"); // Padding above title
    lines.push(ESC + "!" + "\x30"); // Double height and width
    lines.push("TEST TICKET");
    lines.push("\n\n"); // Padding below title

    lines.push(ESC + "!" + "\x00"); // Reset formatting
    lines.push(ESC + "a" + "\x00"); // Left alignment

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
    lines.push("\n\n"); // Extra spacing before footer

    lines.push(ESC + "a" + "\x01"); // Center alignment
    lines.push(`Printed: ${new Date().toLocaleString()}`);
    lines.push("\n\n"); // Extra spacing after printed time

    lines.push("\n\n\n\n\n\n\n\n"); // Feed paper out before cutting
    lines.push(GS + "V" + "\x00"); // Cut paper
    lines.push("\n\n"); // Trailing feed for separation

    return lines.join("");
  }

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }
}

// Initialize the app when the page loads
document.addEventListener("DOMContentLoaded", () => {
  new GitHubIssuePrinter();
});

// Check for Web Bluetooth support
if (!navigator.bluetooth) {
  document.addEventListener("DOMContentLoaded", () => {
    const activityLog = document.getElementById("activityLog");
    activityLog.innerHTML =
      '<p class="no-activity" style="color: #e53e3e;">Web Bluetooth is not supported in this browser. Please use Chrome, Edge, or Opera.</p>';
  });
}
