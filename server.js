const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Create HTTP server
const server = http.createServer((req, res) => {
    if (req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(fs.readFileSync('index.html'));
    } else if (req.url === '/style.css') {
        res.writeHead(200, { 'Content-Type': 'text/css' });
        res.end(fs.readFileSync('style.css'));
    } else if (req.url === '/script.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript' });
        res.end(fs.readFileSync('script.js'));
    } else {
        res.writeHead(404);
        res.end('Not found');
    }
});

// Create WebSocket server
const wss = new WebSocket.Server({ server });

// CRC-16 Calculation
function calculateCRC16(data) {
    let crc = 0xFFFF;
    for (let i = 0; i < data.length; i++) {
        crc ^= data[i];
        for (let j = 0; j < 8; j++) {
            if (crc & 0x0001) {
                crc = (crc >> 1) ^ 0xA001;
            } else {
                crc >>= 1;
            }
        }
    }
    return crc;
}

// Convert hex string to bytes - FIXED
function hexStringToBytes(hex) {
    // Convert to string if it's a Buffer
    if (Buffer.isBuffer(hex)) {
        hex = hex.toString();
    }
    
    // Remove spaces from the hex string
    hex = hex.trim().replace(/\s/g, '');
    
    const bytes = [];
    for (let i = 0; i < hex.length; i += 2) {
        const byte = hex.slice(i, i + 2);
        if (byte.length === 2) {
            bytes.push(parseInt(byte, 16));
        }
    }
    return bytes;
}

// Convert bytes to hex string
function bytesToHexString(bytes) {
    return bytes.map(b => ('0' + b.toString(16).toUpperCase()).slice(-2)).join(' ');
}

// Parse Modbus TCP frame
function parseModbusFrame(frameHex) {
    try {
        console.log('Parsing frame:', frameHex);
        const bytes = hexStringToBytes(frameHex);
        
        console.log('Converted to bytes:', bytes);
        
        if (bytes.length < 12) {
            return { error: `Frame too short (${bytes.length} bytes)` };
        }
        
        const transactionId = (bytes[0] << 8) | bytes[1];
        const protocolId = (bytes[2] << 8) | bytes[3];
        const length = (bytes[4] << 8) | bytes[5];
        const unitId = bytes[6];
        const functionCode = bytes[7];
        const startAddress = (bytes[8] << 8) | bytes[9];
        const quantity = (bytes[10] << 8) | bytes[11];
        
        return {
            transactionId,
            protocolId,
            length,
            unitId,
            functionCode,
            startAddress,
            quantity,
            valid: true
        };
    } catch (error) {
        return { error: error.message };
    }
}

// Generate mock Modbus response
function generateMockResponse(frame) {
    const bytes = [];
    
    // Transaction ID
    bytes.push((frame.transactionId >> 8) & 0xFF);
    bytes.push(frame.transactionId & 0xFF);
    
    // Protocol ID
    bytes.push(0x00);
    bytes.push(0x00);
    
    // Length (will be updated)
    let lengthPos = bytes.length;
    bytes.push(0x00);
    bytes.push(0x00);
    
    // Unit ID
    bytes.push(frame.unitId & 0xFF);
    
    // Function Code
    bytes.push(frame.functionCode & 0xFF);
    
    // Byte Count (for read operations)
    bytes.push((frame.quantity * 2) & 0xFF);
    
    // Mock data (random register values)
    for (let i = 0; i < frame.quantity; i++) {
        bytes.push(Math.floor(Math.random() * 256));
        bytes.push(Math.floor(Math.random() * 256));
    }
    
    // Update length
    const lengthValue = bytes.length - 6;
    bytes[lengthPos] = (lengthValue >> 8) & 0xFF;
    bytes[lengthPos + 1] = lengthValue & 0xFF;
    
    // CRC-16
    const pdu = bytes.slice(6);
    const crc = calculateCRC16(pdu);
    bytes.push(crc & 0xFF);
    bytes.push((crc >> 8) & 0xFF);
    
    return bytesToHexString(bytes);
}

// WebSocket connection handling
wss.on('connection', (ws) => {
    console.log('✅ Client connected');
    ws.send('Connected to Modbus TCP/IP WebSocket Server');
    
    ws.on('message', (message) => {
        console.log(`📨 Received from client: ${message}`);
        
        // Parse the Modbus frame
        const parsedFrame = parseModbusFrame(message);
        
        if (parsedFrame.error) {
            console.log(`❌ Error: ${parsedFrame.error}`);
            ws.send(`Error parsing frame: ${parsedFrame.error}`);
            return;
        }
        
        console.log('✓ Frame parsed successfully:', parsedFrame);
        
        // Generate mock response
        const response = generateMockResponse(parsedFrame);
        console.log(`📤 Sending response: ${response}`);
        
        setTimeout(() => {
            ws.send(`Response - Transaction: ${parsedFrame.transactionId}, Data: ${response}`);
        }, 100);
    });
    
    ws.on('close', () => {
        console.log('❌ Client disconnected');
    });
    
    ws.on('error', (error) => {
        console.error('⚠️ WebSocket error:', error);
    });
});

// Start server
const PORT = 8080;
server.listen(PORT, () => {
    console.log(`✅ Modbus TCP/IP WebSocket Server running on http://localhost:${PORT}`);
    console.log(`📡 WebSocket server ready at ws://localhost:${PORT}`);
});