// --- Node.js Backend (Requires: npm install express cors) ---
const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// Allow the React frontend (running on a different port/origin) to access this server
app.use(cors());

// Define the core Git command format
const GIT_COMMAND = "git log --pretty=format:'%H|%P|%an|%ad|%s' --name-only";

/**
 * Endpoint to fetch the git log data.
 * The 'repoPath' query parameter is used to specify the directory.
 */
app.get('/api/commits', (req, res) => {
    // Get the path from the query parameter. If none, use the server's current directory.
    const repoPath = req.query.repoPath || process.cwd();

    // Determine the working directory for the git command
    const cwd = path.resolve(repoPath);

    // SECURITY / VALIDATION: Check if the directory exists and is a git repository
    if (!fs.existsSync(cwd)) {
        return res.status(400).send(`Error: Directory does not exist at path: ${cwd}`);
    }
    if (!fs.existsSync(path.join(cwd, '.git'))) {
        return res.status(400).send(`Error: Not a Git repository. '.git' directory not found in: ${cwd}`);
    }

    console.log(`Executing git log in directory: ${cwd}`);

    // Execute the Git command within the specified directory (cwd option)
    exec(GIT_COMMAND, { cwd: cwd, maxBuffer: 1024 * 5000 }, (error, stdout, stderr) => {
        if (error) {
            console.error(`exec error: ${error.message}`);
            return res.status(500).json({ 
                error: 'Failed to run git command in the specified directory.', 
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

/**
 * NEW: Endpoint to fetch the diff (code changes) for a specific file in a commit.
 * Requires: commitHash and filePath as query parameters.
 */
app.get('/api/diff', (req, res) => {
    const { commitHash, filePath } = req.query;
    const cwd = req.query.repoPath || process.cwd();

    if (!commitHash || !filePath) {
        return res.status(400).send('Missing required parameters: commitHash and filePath.');
    }
    
    // Command: git show <commitHash> -- <filePath>
    const GIT_DIFF_COMMAND = `git show ${commitHash} -- ${filePath}`;
    
    console.log(`Executing diff command in directory: ${cwd}`);
    console.log(`Command: ${GIT_DIFF_COMMAND}`);

    // Execute the Git command within the specified directory (cwd option)
    exec(GIT_DIFF_COMMAND, { cwd: cwd, maxBuffer: 1024 * 5000 }, (error, stdout, stderr) => {
        if (error) {
            console.error(`exec error: ${error.message}`);
            return res.status(500).json({ 
                error: 'Failed to run git show command.', 
                details: error.message,
                stderr: stderr
            });
        }
        
        // Send the raw diff output back to the client
        res.status(200).send(stdout);
    });
});


app.listen(PORT, () => {
    console.log(`Git Explorer Backend running at http://localhost:${PORT}`);
    console.log("Ready to accept repository paths via the frontend.");
});
