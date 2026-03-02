// index.js
require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const ptp = require('pdf-to-printer');
const fs = require('fs');
const path = require('path');

// Ensure the temp directory exists
const tempDir = path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir);
}

// Initialize the bot
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });

console.log('🤖 Print Bot is running! Send a PDF or image directly to the chat.');

// Allowed image MIME types
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/jpg'];

// ──────────────────────────────────────────────
// Helper: Check if the printer is ready
// ──────────────────────────────────────────────
async function isPrinterReady(chatId) {
    try {
        const printerName = process.env.PRINTER_NAME;
        const printers = await ptp.getPrinters();
        const found = printers.find(
            (p) => p.name === printerName || p.deviceId === printerName
        );
        if (!found) {
            await bot.sendMessage(chatId, `🚫 Printer "${printerName}" is not connected. Please connect the printer and try again.`);
            return false;
        }
        return true;
    } catch (error) {
        await bot.sendMessage(chatId, `❌ Could not verify printer status: ${error.message}`);
        return false;
    }
}

// ──────────────────────────────────────────────
// /status - Check if the printer is available
// ──────────────────────────────────────────────
bot.onText(/\/status/, async (msg) => {
    const chatId = msg.chat.id;
    const printerName = process.env.PRINTER_NAME;

    try {
        const printers = await ptp.getPrinters();
        const found = printers.find(
            (p) => p.name === printerName || p.deviceId === printerName
        );

        if (found) {
            bot.sendMessage(chatId, `✅ Printer "${printerName}" is available and connected.`);
        } else {
            const available = printers.map((p) => p.name).join('\n  • ');
            bot.sendMessage(
                chatId,
                `⚠️ Printer "${printerName}" was NOT found.\n\nAvailable printers:\n  • ${available || 'None detected'}`
            );
        }
    } catch (error) {
        console.error('Status Check Error:', error);
        bot.sendMessage(chatId, `❌ Could not check printer status: ${error.message}`);
    }
});

// ──────────────────────────────────────────────
// /delete - Delete all files from the temp folder
// ──────────────────────────────────────────────
bot.onText(/\/delete/, async (msg) => {
    const chatId = msg.chat.id;

    try {
        const files = fs.readdirSync(tempDir);

        if (files.length === 0) {
            return bot.sendMessage(chatId, '📂 Temp folder is already empty. Nothing to delete.');
        }

        let deletedCount = 0;
        for (const file of files) {
            const filePath = path.join(tempDir, file);
            // Only delete files, not subdirectories
            if (fs.statSync(filePath).isFile()) {
                fs.unlinkSync(filePath);
                deletedCount++;
            }
        }

        bot.sendMessage(chatId, `🗑️ Deleted ${deletedCount} file(s) from the temp folder.`);
    } catch (error) {
        console.error('Delete Error:', error);
        bot.sendMessage(chatId, `❌ Error deleting temp files: ${error.message}`);
    }
});

// ──────────────────────────────────────────────
// Handle PDF documents
// ──────────────────────────────────────────────
bot.on('document', async (msg) => {
    const chatId = msg.chat.id;
    const document = msg.document;

    const isPDF = document.mime_type === 'application/pdf';
    const isImage = ALLOWED_IMAGE_TYPES.includes(document.mime_type);

    if (!isPDF && !isImage) {
        return bot.sendMessage(chatId, '❌ Please send a valid PDF or image file (JPG, PNG, JPEG).');
    }

    // Check printer before downloading
    const ready = await isPrinterReady(chatId);
    if (!ready) return;

    const fileType = isPDF ? 'PDF' : 'Image';
    bot.sendMessage(chatId, `📥 Downloading ${fileType}...`);

    try {
        const downloadedFilePath = await bot.downloadFile(document.file_id, tempDir);

        bot.sendMessage(chatId, '🖨️ Download complete. Sending to printer (B&W)...');

        await ptp.print(downloadedFilePath, {
            printer: process.env.PRINTER_NAME,
            monochrome: true
        });

        fs.unlinkSync(downloadedFilePath);
        bot.sendMessage(chatId, `✅ Successfully printed: ${document.file_name}`);

    } catch (error) {
        console.error('Print Job Error:', error);
        bot.sendMessage(chatId, `❌ Error during printing: ${error.message}`);
    }
});

// ──────────────────────────────────────────────
// Handle images sent as photos (compressed)
// ──────────────────────────────────────────────
bot.on('photo', async (msg) => {
    const chatId = msg.chat.id;

    // Telegram sends multiple sizes; pick the highest resolution (last in array)
    const photo = msg.photo[msg.photo.length - 1];

    // Check printer before downloading
    const ready = await isPrinterReady(chatId);
    if (!ready) return;

    bot.sendMessage(chatId, '📥 Downloading image...');

    try {
        const downloadedFilePath = await bot.downloadFile(photo.file_id, tempDir);

        bot.sendMessage(chatId, '🖨️ Download complete. Sending to printer (B&W)...');

        await ptp.print(downloadedFilePath, {
            printer: process.env.PRINTER_NAME,
            monochrome: true
        });

        fs.unlinkSync(downloadedFilePath);
        bot.sendMessage(chatId, '✅ Successfully printed the image!');

    } catch (error) {
        console.error('Photo Print Error:', error);
        bot.sendMessage(chatId, `❌ Error during printing: ${error.message}`);
    }
});

// Error handling
bot.on('polling_error', (error) => {
    console.error(`Polling Error:`, error.message);
});