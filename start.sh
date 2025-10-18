#!/bin/bash

echo "🖨️  GitHub Issue Printer"
echo "========================"
echo ""
echo "Starting local web server..."
echo "Open your browser to: http://localhost:8000"
echo ""
echo "Make sure to use Chrome, Edge, or Opera for Web Bluetooth support!"
echo ""

# Check if Python 3 is available
if command -v python3 &> /dev/null; then
    python3 -m http.server 8000
elif command -v python &> /dev/null; then
    python -m SimpleHTTPServer 8000
else
    echo "❌ Python not found. Please install Python to run the local server."
    echo "Alternatively, you can open index.html directly in your browser."
    exit 1
fi

