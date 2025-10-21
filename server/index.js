// --- Node.js Backend (Requires: npm install express cors) ---
import express from 'express'
import cors from 'cors';
import { exec } from 'child_process';

const app = express();
const PORT = 3000;

// Allow the React frontend (running on a different port/origin) to access this server
app.use(cors());

// Define the Git command to run
const GIT_COMMAND = "git log --pretty=format:'%H|%P|%an|%ad|%s' --name-only";

/**
 * Endpoint to fetch the git log data.
 * NOTE: The server MUST be run from the root directory of your Git repository.
 */
app.get('/api/commits', (req, res) => {
    console.log(`Executing command: ${GIT_COMMAND}`);

    // Execute the Git command
    exec(GIT_COMMAND, { maxBuffer: 1024 * 5000 }, (error, stdout, stderr) => {
        if (error) {
            console.error(`exec error: ${error.message}`);
            return res.status(500).json({ 
                error: 'Failed to run git command. Ensure the server is run from a git repository root.', 
                details: error.message,
                stderr: stderr
            });
        }
        if (stderr) {
            // Git often outputs informational messages to stderr, but we can log them
            console.warn(`Git stderr: ${stderr}`);
        }

        // Send the raw log output back to the client
        res.status(200).send(stdout);
    });
});

app.listen(PORT, () => {
    console.log(`Git Explorer Backend running at http://localhost:${PORT}`);
    console.log("!!! IMPORTANT: Make sure to run this server from the root of your Git repository !!!");
});
