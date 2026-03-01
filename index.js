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

console.log('🤖 Print Bot is running! Send a PDF directly to the chat.');

// Listen for any document sent to the bot
bot.on('document', async (msg) => {
    const chatId = msg.chat.id;
    const document = msg.document;

    // 1. Verify it is a PDF
    if (document.mime_type !== 'application/pdf') {
        return bot.sendMessage(chatId, '❌ Please send a valid PDF file.');
    }

    bot.sendMessage(chatId, '📥 Downloading PDF...');

    try {
        // 2. Download the file via Telegram API
        // This natively downloads to the directory we specify
        const downloadedFilePath = await bot.downloadFile(document.file_id, tempDir);

        bot.sendMessage(chatId, '🖨️ Download complete. Sending to printer (B&W)...');

        // 3. Print the file using pdf-to-printer
        await ptp.print(downloadedFilePath, {
            printer: process.env.PRINTER_NAME,
            monochrome: true
        });

        // 4. Cleanup and Feedback
        fs.unlinkSync(downloadedFilePath); // Delete the temp file
        bot.sendMessage(chatId, `✅ Successfully printed: ${document.file_name}`);

    } catch (error) {
        console.error('Print Job Error:', error);
        bot.sendMessage(chatId, `❌ Error during printing: ${error.message}`);
    }
});

// Error handling
bot.on('polling_error', (error) => {
    console.error(`Polling Error:`, error.message);
});