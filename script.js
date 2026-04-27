// ============================================
// Checksum Functions
// ============================================

function calculateLRC(data) {
    let lrc = 0;
    for (let i = 0; i < data.length; i++) {
        lrc += data[i];
    }
    lrc = ((lrc ^ 0xFF) + 1) & 0xFF;
    return lrc;
}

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

function bytesToHex(bytes) {
    return bytes.map(b => ('0' + b.toString(16).toUpperCase()).slice(-2)).join(' ');
}

function hexStringToBytes(hex) {
    hex = hex.replace(/\s/g, '').replace(/:/g, '');
    const bytes = [];
    for (let i = 0; i < hex.length; i += 2) {
        const byte = hex.slice(i, i + 2);
        if (byte.length === 2) {
            bytes.push(parseInt(byte, 16));
        }
    }
    return bytes;
}

// ============================================
// Logging Function (Define early!)
// ============================================

let logCount = 0;

function addLog(message, type = 'info') {
    logCount++;
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    const timestamp = new Date().toLocaleTimeString();
    entry.textContent = `[${timestamp}] ${message}`;
    const logElement = document.getElementById('log');
    if (logElement) {
        logElement.appendChild(entry);
        logElement.scrollTop = logElement.scrollHeight;
        
        if (logCount > 50) {
            logElement.removeChild(logElement.firstChild);
            logCount--;
        }
    }
}

// ============================================
// Frame Builders
// ============================================

function buildASCIIFrame(slaveId, functionCode, startAddress, quantity) {
    const pdu = [
        parseInt(slaveId),
        parseInt(functionCode),
        (parseInt(startAddress) >> 8) & 0xFF,
        parseInt(startAddress) & 0xFF,
        (parseInt(quantity) >> 8) & 0xFF,
        parseInt(quantity) & 0xFF
    ];

    const lrc = calculateLRC(pdu);
    const hexString = bytesToHex(pdu);
    const lrcHex = ('0' + lrc.toString(16).toUpperCase()).slice(-2);
    
    return {
        frame: ':' + hexString.replace(/ /g, '') + lrcHex,
        frameBinary: [...pdu, lrc],
        pdu: pdu,
        checksum: lrc,
        type: 'ASCII'
    };
}

function buildRTUFrame(slaveId, functionCode, startAddress, quantity) {
    const pdu = [
        parseInt(slaveId),
        parseInt(functionCode),
        (parseInt(startAddress) >> 8) & 0xFF,
        parseInt(startAddress) & 0xFF,
        (parseInt(quantity) >> 8) & 0xFF,
        parseInt(quantity) & 0xFF
    ];

    const crc = calculateCRC16(pdu);
    const crcLo = crc & 0xFF;
    const crcHi = (crc >> 8) & 0xFF;
    
    const fullFrame = [...pdu, crcLo, crcHi];
    
    return {
        frame: bytesToHex(fullFrame),
        frameBinary: fullFrame,
        pdu: pdu,
        checksum: crc,
        checksumLo: crcLo,
        checksumHi: crcHi,
        type: 'RTU'
    };
}

function buildTCPIPFrame(slaveId, functionCode, startAddress, quantity) {
    const transactionId = Math.floor(Math.random() * 65535);
    const protocolId = 0x0000;
    const length = 6;

    const tcpHeader = [
        (transactionId >> 8) & 0xFF,
        transactionId & 0xFF,
        (protocolId >> 8) & 0xFF,
        protocolId & 0xFF,
        (length >> 8) & 0xFF,
        length & 0xFF
    ];

    const pdu = [
        parseInt(slaveId),
        parseInt(functionCode),
        (parseInt(startAddress) >> 8) & 0xFF,
        parseInt(startAddress) & 0xFF,
        (parseInt(quantity) >> 8) & 0xFF,
        parseInt(quantity) & 0xFF
    ];

    const crc = calculateCRC16(pdu);
    const crcLo = crc & 0xFF;
    const crcHi = (crc >> 8) & 0xFF;

    const fullFrame = [...tcpHeader, ...pdu, crcLo, crcHi];

    return {
        frame: bytesToHex(fullFrame),
        frameBinary: fullFrame,
        tcpHeader: tcpHeader,
        pdu: pdu,
        checksum: crc,
        checksumLo: crcLo,
        checksumHi: crcHi,
        transactionId: transactionId,
        type: 'TCP/IP'
    };
}

// ============================================
// Global Variables
// ============================================

let currentProtocol = 'ASCII';
let currentFrameData = null;

// ============================================
// Initialize - Wait for DOM
// ============================================

document.addEventListener('DOMContentLoaded', function() {
    
    console.log('DOM loaded, initializing...');
    addLog('Application started', 'info');
    
    // ============================================
    // Protocol Selection
    // ============================================

    const protoButtons = document.querySelectorAll('.proto-btn');
    console.log('Found proto buttons:', protoButtons.length);
    
    protoButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            protoButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentProtocol = btn.dataset.protocol;
            console.log('Protocol changed to:', currentProtocol);
            addLog(`Protocol changed to: ${currentProtocol}`, 'info');
            resetDisplay();
        });
    });

    function resetDisplay() {
        document.getElementById('frameTable').innerHTML = 'Configure parameters and click "Build & Send Frame" to generate';
        document.getElementById('breakdown').innerHTML = 'Breakdown will appear here';
        document.getElementById('checksumDisplay').innerHTML = 'Checksum will appear here';
        document.getElementById('responseDisplay').innerHTML = 'Response will appear here';
    }

    // ============================================
    // Build & Send
    // ============================================

    const buildBtn = document.getElementById('buildBtn');
    console.log('Build button found:', buildBtn);
    
    if (buildBtn) {
        buildBtn.addEventListener('click', () => {
            console.log('Build button clicked');
            const slaveId = document.getElementById('slaveId').value;
            const functionCode = document.getElementById('functionCode').value;
            const startAddress = document.getElementById('startAddress').value;
            const quantity = document.getElementById('quantity').value;

            console.log('Values:', slaveId, functionCode, startAddress, quantity);

            if (!slaveId || !functionCode || !startAddress || !quantity) {
                alert('Please fill in all fields');
                return;
            }

            let frameData;
            if (currentProtocol === 'ASCII') {
                frameData = buildASCIIFrame(slaveId, functionCode, startAddress, quantity);
            } else if (currentProtocol === 'RTU') {
                frameData = buildRTUFrame(slaveId, functionCode, startAddress, quantity);
            } else {
                frameData = buildTCPIPFrame(slaveId, functionCode, startAddress, quantity);
            }

            currentFrameData = frameData;
            displayFrame(frameData);
            displayBreakdown(frameData, slaveId, functionCode, startAddress, quantity);
            displayChecksum(frameData);

            // Simulate response
            const simulatedResponse = simulateResponse(frameData);
            setTimeout(() => {
                displayResponse(simulatedResponse);
                addLog(`Simulated response: ${simulatedResponse}`, 'success');
            }, 500);

            addLog(`Generated ${currentProtocol} frame - Slave: ${slaveId}, Function: ${functionCode}`, 'info');
        });
    } else {
        console.error('Build button not found!');
    }

    function simulateResponse(frameData) {
        if (frameData.type === 'ASCII') {
            const responseData = [
                frameData.pdu[0],
                frameData.pdu[1],
                0x02,
                Math.floor(Math.random() * 256),
                Math.floor(Math.random() * 256)
            ];
            const lrc = calculateLRC(responseData);
            const hex = bytesToHex(responseData);
            const lrcHex = ('0' + lrc.toString(16).toUpperCase()).slice(-2);
            return ':' + hex.replace(/ /g, '') + lrcHex;
        } else {
            const responseData = [
                frameData.pdu[0],
                frameData.pdu[1],
                0x02,
                Math.floor(Math.random() * 256),
                Math.floor(Math.random() * 256)
            ];
            const crc = calculateCRC16(responseData);
            const crcLo = crc & 0xFF;
            const crcHi = (crc >> 8) & 0xFF;
            const fullResponse = [...responseData, crcLo, crcHi];
            
            if (frameData.type === 'TCP/IP') {
                const tcpHeader = frameData.tcpHeader;
                const fullResponseWithHeader = [...tcpHeader, ...fullResponse];
                return bytesToHex(fullResponseWithHeader);
            } else {
                return bytesToHex(fullResponse);
            }
        }
    }

    // ============================================
    // Display Functions
    // ============================================

    function displayFrame(data) {
        let tableHTML = '';
        
        if (currentProtocol === 'ASCII') {
            tableHTML = displayASCIIFrameTable(data);
        } else if (currentProtocol === 'RTU') {
            tableHTML = displayRTUFrameTable(data);
        } else {
            tableHTML = displayTCPIPFrameTable(data);
        }
        
        document.getElementById('frameTable').innerHTML = tableHTML;
    }

    function displayASCIIFrameTable(data) {
        const pdu = data.pdu;
        const checksum = data.checksum;
        
        let html = `
            <table class="frame-table">
                <thead>
                    <tr>
                        <th>Frame Part</th>
                        <th>Hex Value</th>
                        <th>Description</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="frame-label-cell">Start Delimiter</td>
                        <td class="frame-hex-cell">:</td>
                        <td class="frame-desc-cell">Marks beginning of frame</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Slave ID</td>
                        <td class="frame-hex-cell">${('0' + pdu[0].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Device address</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Function Code</td>
                        <td class="frame-hex-cell">${('0' + pdu[1].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Operation (03=Read)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Start Address</td>
                        <td class="frame-hex-cell">${('0' + pdu[2].toString(16).toUpperCase()).slice(-2)} ${('0' + pdu[3].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Where to read from</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Quantity</td>
                        <td class="frame-hex-cell">${('0' + pdu[4].toString(16).toUpperCase()).slice(-2)} ${('0' + pdu[5].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Number of registers</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">LRC Checksum</td>
                        <td class="frame-hex-cell">${('0' + checksum.toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Error detection</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">End Delimiter</td>
                        <td class="frame-hex-cell">CR/LF</td>
                        <td class="frame-desc-cell">Marks end of frame</td>
                    </tr>
                </tbody>
            </table>
            <div class="full-frame-box">
                <div class="full-frame-label">Complete Frame (HEX):</div>
                ${data.frame}
            </div>
        `;
        
        return html;
    }

    function displayRTUFrameTable(data) {
        const pdu = data.pdu;
        const checksumLo = data.checksumLo;
        const checksumHi = data.checksumHi;
        
        let html = `
            <table class="frame-table">
                <thead>
                    <tr>
                        <th>Frame Part</th>
                        <th>Hex Value</th>
                        <th>Description</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="frame-label-cell">Slave ID</td>
                        <td class="frame-hex-cell">${('0' + pdu[0].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Device address</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Function Code</td>
                        <td class="frame-hex-cell">${('0' + pdu[1].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Operation (03=Read)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Start Address</td>
                        <td class="frame-hex-cell">${('0' + pdu[2].toString(16).toUpperCase()).slice(-2)} ${('0' + pdu[3].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Where to read from</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Quantity</td>
                        <td class="frame-hex-cell">${('0' + pdu[4].toString(16).toUpperCase()).slice(-2)} ${('0' + pdu[5].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Number of registers</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">CRC-16 (Low Byte)</td>
                        <td class="frame-hex-cell">${('0' + checksumLo.toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Error detection (LSB)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">CRC-16 (High Byte)</td>
                        <td class="frame-hex-cell">${('0' + checksumHi.toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Error detection (MSB)</td>
                    </tr>
                </tbody>
            </table>
            <div class="full-frame-box">
                <div class="full-frame-label">Complete Frame (HEX):</div>
                ${data.frame}
            </div>
        `;
        
        return html;
    }

    function displayTCPIPFrameTable(data) {
        const tcpHeader = data.tcpHeader;
        const pdu = data.pdu;
        const checksumLo = data.checksumLo;
        const checksumHi = data.checksumHi;
        
        let html = `
            <table class="frame-table">
                <thead>
                    <tr>
                        <th>Frame Part</th>
                        <th>Hex Value</th>
                        <th>Description</th>
                    </tr>
                </thead>
                <tbody>
                    <tr style="background: #fff3cd;">
                        <td colspan="3" class="frame-label-cell">📡 TCP/IP HEADER (6 bytes)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Transaction ID</td>
                        <td class="frame-hex-cell">${('0' + tcpHeader[0].toString(16).toUpperCase()).slice(-2)} ${('0' + tcpHeader[1].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Request identifier</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Protocol ID</td>
                        <td class="frame-hex-cell">${('0' + tcpHeader[2].toString(16).toUpperCase()).slice(-2)} ${('0' + tcpHeader[3].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Always 0x0000 (Modbus)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Length</td>
                        <td class="frame-hex-cell">${('0' + tcpHeader[4].toString(16).toUpperCase()).slice(-2)} ${('0' + tcpHeader[5].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Payload size (6 bytes)</td>
                    </tr>
                    <tr style="background: #d1ecf1;">
                        <td colspan="3" class="frame-label-cell">📦 MODBUS PDU (6 bytes)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Slave ID</td>
                        <td class="frame-hex-cell">${('0' + pdu[0].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Device address</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Function Code</td>
                        <td class="frame-hex-cell">${('0' + pdu[1].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Operation (03=Read)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Start Address</td>
                        <td class="frame-hex-cell">${('0' + pdu[2].toString(16).toUpperCase()).slice(-2)} ${('0' + pdu[3].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Where to read from</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">Quantity</td>
                        <td class="frame-hex-cell">${('0' + pdu[4].toString(16).toUpperCase()).slice(-2)} ${('0' + pdu[5].toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Number of registers</td>
                    </tr>
                    <tr style="background: #d4edda;">
                        <td colspan="3" class="frame-label-cell">✓ CHECKSUM (2 bytes)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">CRC-16 (Low Byte)</td>
                        <td class="frame-hex-cell">${('0' + checksumLo.toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Error detection (LSB)</td>
                    </tr>
                    <tr>
                        <td class="frame-label-cell">CRC-16 (High Byte)</td>
                        <td class="frame-hex-cell">${('0' + checksumHi.toString(16).toUpperCase()).slice(-2)}</td>
                        <td class="frame-desc-cell">Error detection (MSB)</td>
                    </tr>
                </tbody>
            </table>
            <div class="full-frame-box">
                <div class="full-frame-label">Complete Frame (HEX):</div>
                ${data.frame}
            </div>
        `;
        
        return html;
    }

    function displayBreakdown(data, slaveId, functionCode, startAddress, quantity) {
        let breakdown = '<div>';

        if (currentProtocol === 'ASCII') {
            breakdown += `
                <div class="breakdown-line">
                    <span class="breakdown-label">Start:</span>
                    <span class="breakdown-value">:</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Slave ID:</span>
                    <span class="breakdown-value">${('0' + parseInt(slaveId).toString(16).toUpperCase()).slice(-2)} (${slaveId})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Function Code:</span>
                    <span class="breakdown-value">${('0' + parseInt(functionCode).toString(16).toUpperCase()).slice(-2)} (${functionCode})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Start Address:</span>
                    <span class="breakdown-value">${('000' + parseInt(startAddress).toString(16).toUpperCase()).slice(-4)} (${startAddress})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Quantity:</span>
                    <span class="breakdown-value">${('000' + parseInt(quantity).toString(16).toUpperCase()).slice(-4)} (${quantity})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">LRC Checksum:</span>
                    <span class="breakdown-value">${('0' + data.checksum.toString(16).toUpperCase()).slice(-2)}</span>
                </div>
            `;
        } else if (currentProtocol === 'RTU') {
            breakdown += `
                <div class="breakdown-line">
                    <span class="breakdown-label">Slave ID:</span>
                    <span class="breakdown-value">${bytesToHex([parseInt(slaveId)])} (${slaveId})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Function Code:</span>
                    <span class="breakdown-value">${bytesToHex([parseInt(functionCode)])} (${functionCode})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Start Address:</span>
                    <span class="breakdown-value">${('000' + parseInt(startAddress).toString(16).toUpperCase()).slice(-4)} (${startAddress})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Quantity:</span>
                    <span class="breakdown-value">${('000' + parseInt(quantity).toString(16).toUpperCase()).slice(-4)} (${quantity})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">CRC-16:</span>
                    <span class="breakdown-value">0x${data.checksum.toString(16).toUpperCase().padStart(4, '0')}</span>
                </div>
            `;
        } else {
            breakdown += `
                <div class="breakdown-line">
                    <span class="breakdown-label">Transaction ID:</span>
                    <span class="breakdown-value">${bytesToHex(data.tcpHeader.slice(0, 2))} (${data.transactionId})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Protocol ID:</span>
                    <span class="breakdown-value">${bytesToHex(data.tcpHeader.slice(2, 4))}</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Length:</span>
                    <span class="breakdown-value">${bytesToHex(data.tcpHeader.slice(4, 6))} (6 bytes)</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Slave ID:</span>
                    <span class="breakdown-value">${bytesToHex([parseInt(slaveId)])} (${slaveId})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Function Code:</span>
                    <span class="breakdown-value">${bytesToHex([parseInt(functionCode)])} (${functionCode})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Start Address:</span>
                    <span class="breakdown-value">${('000' + parseInt(startAddress).toString(16).toUpperCase()).slice(-4)} (${startAddress})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">Quantity:</span>
                    <span class="breakdown-value">${('000' + parseInt(quantity).toString(16).toUpperCase()).slice(-4)} (${quantity})</span>
                </div>
                <div class="breakdown-line">
                    <span class="breakdown-label">CRC-16:</span>
                    <span class="breakdown-value">0x${data.checksum.toString(16).toUpperCase().padStart(4, '0')}</span>
                </div>
            `;
        }

        breakdown += '</div>';
        document.getElementById('breakdown').innerHTML = breakdown;
    }

    function displayChecksum(data) {
        let checksumInfo = '';

        if (currentProtocol === 'ASCII') {
            checksumInfo = `
                <p><strong>LRC (Longitudinal Redundancy Check) Calculation:</strong></p>
                <p>Method: Sum all bytes, XOR with 0xFF, add 1</p>
                <p>PDU Bytes: ${data.pdu.map(b => '0x' + ('0' + b.toString(16).toUpperCase()).slice(-2)).join(' + ')}</p>
                <p><strong>Result: 0x${data.checksum.toString(16).toUpperCase().padStart(2, '0')}</strong></p>
            `;
        } else {
            checksumInfo = `
                <p><strong>CRC-16 Calculation (Polynomial: 0xA001):</strong></p>
                <p>PDU: ${bytesToHex(data.pdu)}</p>
                <p><strong>Result: 0x${data.checksum.toString(16).toUpperCase().padStart(4, '0')}</strong></p>
                <p>Low Byte: 0x${data.checksumLo.toString(16).toUpperCase().padStart(2, '0')} | High Byte: 0x${data.checksumHi.toString(16).toUpperCase().padStart(2, '0')}</p>
            `;
        }

        document.getElementById('checksumDisplay').innerHTML = checksumInfo;
    }

    function displayResponse(responseHex) {
        let html = `<div>
            <strong>Response (HEX):</strong><br>
            <span style="color: #00ff00; font-family: 'Courier New', monospace;">${responseHex}</span><br><br>
            <strong>Response Breakdown:</strong><br>
        `;
        
        try {
            const bytes = hexStringToBytes(responseHex);
            html += `Bytes Received: ${bytes.length}<br>`;
            
            if (bytes.length >= 5) {
                html += `Slave ID: 0x${bytes[0].toString(16).toUpperCase().padStart(2, '0')}<br>`;
                html += `Function Code: 0x${bytes[1].toString(16).toUpperCase().padStart(2, '0')}<br>`;
                html += `Byte Count: 0x${bytes[2].toString(16).toUpperCase().padStart(2, '0')}<br>`;
                html += `Data: ${bytesToHex(bytes.slice(3, -2))}<br>`;
            }
        } catch (e) {
            html += `Error parsing response<br>`;
        }
        
        html += `</div>`;
        document.getElementById('responseDisplay').innerHTML = html;
    }

    // Clear log button
    const clearLogBtn = document.getElementById('clearLog');
    if (clearLogBtn) {
        clearLogBtn.addEventListener('click', () => {
            document.getElementById('log').innerHTML = '';
            logCount = 0;
            addLog('Log cleared', 'info');
        });
    }

}); // End DOMContentLoaded