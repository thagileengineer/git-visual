import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Layers, GitCommit, FileText, Code, Maximize2, Minimize2, FolderOpen, RefreshCw, XCircle } from 'lucide-react';

// --- UTILITY FUNCTIONS ---

/**
 * Parses the raw output from a specially formatted `git log` command.
 * Command expected: git log --pretty=format:'%H|%P|%an|%ad|%s' --name-only
 *
 * @param {string} rawLog The raw text output from the git log command.
 * @returns {Array<Object>} An array of parsed commit objects.
 */
const parseGitLog = (rawLog) => {
  const commits = [];
  const lines = rawLog.trim().split('\n');

  // Regex to match the custom format: HASH|PARENTS|AUTHOR|DATE|MESSAGE
  const commitHeaderRegex = /([a-f0-9]{40})\|([a-f0-9\s]*)\|([^|]+)\|([^|]+)\|(.*)/;

  let currentCommit = null;

  for (const line of lines) {
    if (!line.trim()) continue;

    const match = line.match(commitHeaderRegex);
    if (match) {
      // If we are starting a new commit, push the previous one if it exists
      if (currentCommit) {
        commits.push(currentCommit);
      }

      // Start a new commit object
      const [
        _, // The full matched string (ignored)
        id,
        parentsString,
        author,
        timestamp,
        message
      ] = match;

      currentCommit = {
        id: id.substring(0, 8), // Store only the short ID for display
        fullId: id,
        message: message.trim(),
        author: author.trim(),
        timestamp: new Date(timestamp.trim()).toLocaleString(),
        parents: parentsString.trim().split(/\s+/).filter(p => p).map(p => p.substring(0, 8)),
        filesChanged: [],
        branch: 'N/A' // Branch info is not available in this simple log format
      };
    } else if (currentCommit) {
      // This line is a file path (due to --name-only)
      currentCommit.filesChanged.push(line.trim());
    }
  }

  // Push the last commit
  if (currentCommit) {
    commits.push(currentCommit);
  }

  // Reverse the list so the most recent commit is at the top of the UI
  return commits;
};

// --- COMPONENTS ---

const FileIcon = ({ name }) => {
  const ext = name.split('.').pop().toLowerCase();
  switch (ext) {
    case 'md':
      return <FileText className="w-4 h-4 text-gray-400" />;
    case 'jsx':
    case 'js':
    case 'ts':
    case 'tsx':
      return <Code className="w-4 h-4 text-sky-400" />;
    default:
      return <FileText className="w-4 h-4 text-gray-500" />;
  }
};

/**
 * Main application component.
 */
const App = () => {
  const [rawLog, setRawLog] = useState('');
  const [selectedCommitId, setSelectedCommitId] = useState(null);
  const [isInputExpanded, setIsInputExpanded] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [repoPath, setRepoPath] = useState(''); // NEW: State for custom path

  const commits = useMemo(() => parseGitLog(rawLog), [rawLog]);

  // Set the initial selected commit to the latest one, if available
  useEffect(() => {
    if (commits.length > 0 && selectedCommitId === null) {
      setSelectedCommitId(commits[0].id);
    }
  }, [commits, selectedCommitId]);

  const selectedCommit = useMemo(() =>
    commits.find(c => c.id === selectedCommitId)
  , [selectedCommitId, commits]);

  const handleCommitSelect = useCallback((commitId) => {
    setSelectedCommitId(commitId);
  }, []);

  const GIT_COMMAND = "git log --pretty=format:'%H|%P|%an|%ad|%s' --name-only";
  const BACKEND_URL = "http://localhost:3000/api/commits";

  const fetchCommits = async () => {
    setIsLoading(true);
    setFetchError(null);
    setRawLog(''); // Clear previous data

    // NEW: Build the URL with the repoPath query parameter
    let url = BACKEND_URL;
    if (repoPath) {
        url += `?repoPath=${encodeURIComponent(repoPath)}`;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) {
        // Attempt to read error message from the backend response if possible
        const errorText = await response.text();
        throw new Error(`HTTP error! Status: ${response.status}. Details: ${errorText.substring(0, 100)}...`);
      }
      const data = await response.text();
      setRawLog(data);
    } catch (error) {
      console.error('Fetch error:', error);
      setFetchError(`Could not fetch data from backend. Error: ${error.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Attempt to fetch data on initial load
  useEffect(() => {
      fetchCommits();
  }, []);


  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans antialiased">
      {/* Tailwind CDN must be included for styling to work in this single-file environment */}
      <script src="https://cdn.tailwindcss.com"></script>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap');
        body { font-family: 'Inter', sans-serif; }
        .code-display {
          white-space: pre-wrap;
          word-break: break-word;
          overflow-x: auto;
          font-family: monospace;
          background-color: #1e293b;
          border-radius: 0.5rem;
          padding: 1rem;
        }
        /* Increased max-height for file list on large screens when fully expanded */
        .file-list {
          max-height: calc(100vh - 14rem); /* Adjust based on screen size */
          overflow-y: auto;
        }
        /* Apply height constraints on larger screens for a better side-by-side view */
        @media (min-width: 1024px) {
            .file-list-lg {
                height: calc(100vh - 12rem);
            }
        }
        textarea {
          min-height: 10rem;
        }
      `}</style>
      {/* Changed to w-full for full-screen width */}
      <div className="w-full p-4 lg:p-8">
        <h1 className="text-3xl font-bold mb-6 text-indigo-400 flex items-center">
          <Layers className="w-8 h-8 mr-3"/>
          Full-Stack Git Explorer
        </h1>

        {/* --- CONNECTION / INPUT PANEL --- */}
        <div className="bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700 mb-6 transition-all duration-300">
          <h2 className="text-xl font-semibold text-indigo-300 mb-3">
            Data Source: Backend or Manual
          </h2>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-4">
            <p className="text-sm text-gray-400">
              Fetching data from: <span className="font-mono text-white">{BACKEND_URL}</span>
            </p>
            <button
                onClick={fetchCommits}
                disabled={isLoading}
                className={`flex items-center px-4 py-2 rounded-lg font-semibold transition-colors ${
                    isLoading ? 'bg-gray-600 text-gray-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                }`}
            >
                <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
                {isLoading ? 'Fetching...' : 'Re-sync from Backend'}
            </button>
          </div>

          {/* NEW: Repository Path Input */}
          <div className="mb-4 pt-4 border-t border-gray-700">
            <label htmlFor="repo-path" className="block text-sm font-medium text-gray-400 mb-1">
                Custom Repository Path
            </label>
            <input
                id="repo-path"
                type="text"
                value={repoPath}
                onChange={(e) => setRepoPath(e.target.value)}
                placeholder="e.g., /home/user/my-other-project (Leave empty to use server's default directory)"
                className="w-full p-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {fetchError && (
              <div className="bg-red-900/50 border border-red-700 p-3 rounded-lg text-red-300 flex items-start mb-4">
                  <XCircle className="w-5 h-5 mr-3 flex-shrink-0 mt-0.5" />
                  <div>
                      <p className="font-bold">Connection Error</p>
                      <p className="text-sm">{fetchError}</p>
                      <p className="text-xs mt-1">
                        To fix: Ensure the Node.js server is updated (see instructions below) and running.
                      </p>
                  </div>
              </div>
          )}

          {/* Manual Input Fallback */}
          <div className="border-t border-gray-700 pt-4 mt-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-lg font-semibold text-gray-300">
                Manual Log Paste (Fallback Mode)
              </h3>
              <button
                onClick={() => setIsInputExpanded(!isInputExpanded)}
                className="p-2 rounded-full bg-gray-700 hover:bg-gray-600 transition-colors"
                title={isInputExpanded ? 'Minimize' : 'Maximize'}
              >
                {isInputExpanded ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
              </button>
            </div>

            <div className={`overflow-hidden transition-max-height duration-500 ease-in-out ${isInputExpanded ? 'max-h-96' : 'max-h-0'}`}>
              <p className="text-sm text-gray-400 mb-3">
                If the backend is not running, run the command below (add `-C /path/to/repo` for custom repos) and paste the output here:
              </p>
              <div className="code-display text-base mb-4">
                <code>{GIT_COMMAND}</code>
              </div>
              <textarea
                className="w-full p-3 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={rawLog}
                onChange={(e) => setRawLog(e.target.value)}
                placeholder="Paste your git log output here if the backend is not available..."
              />
            </div>
          </div>
        </div>

        {/* --- VISUALIZATION PANEL --- */}
        {isLoading ? (
            <div className="text-center p-12 bg-gray-800 rounded-xl border border-gray-700">
                <RefreshCw className="w-8 h-8 mx-auto text-indigo-400 animate-spin" />
                <h2 className="text-2xl font-bold text-gray-500 mt-4">
                    Loading Commit Data...
                </h2>
            </div>
        ) : commits.length === 0 && !fetchError ? (
          <div className="text-center p-12 bg-gray-800 rounded-xl border border-gray-700">
            <h2 className="text-2xl font-bold text-gray-500">
              No Git Log Data Loaded
            </h2>
            <p className="text-gray-500 mt-2">
              Paste the log manually or start the Node.js backend.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-full">

            {/* Left Column: Commit Timeline */}
            <div className="lg:col-span-1 bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700 file-list file-list-lg">
              <h2 className="text-xl font-semibold mb-4 text-indigo-300 flex items-center">
                <GitCommit className="w-5 h-5 mr-2" /> Commit History ({commits.length})
              </h2>
              <div className="space-y-3">
                {commits.map((commit) => {
                  const isSelected = commit.id === selectedCommitId;
                  const isMerge = commit.parents.length > 1;

                  return (
                    <div key={commit.fullId} className="relative">
                      <div
                        className={`relative flex items-start p-2 rounded-lg cursor-pointer transition-all ${
                          isSelected ? 'bg-indigo-600 ring-2 ring-indigo-300' : 'hover:bg-gray-700'
                        }`}
                        onClick={() => handleCommitSelect(commit.id)}
                      >
                        <GitCommit className={`w-5 h-5 flex-shrink-0 mr-3 ${isMerge ? 'text-red-400' : 'text-green-400'}`} />
                        <div className="flex flex-col overflow-hidden">
                          <p className="font-medium text-sm truncate">{commit.message}</p>
                          <div className="flex items-center text-xs text-gray-300 mt-0.5">
                            <span className="font-mono text-gray-400 mr-2">{commit.id}</span>
                            <span className="text-gray-400 hidden sm:inline truncate">{commit.author}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Columns: Commit Details */}
            <div className="lg:col-span-3 space-y-6">
              {/* Commit Header & Metadata */}
              <div className="bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-2xl font-bold text-white truncate">
                    {selectedCommit?.message}
                  </h2>
                  <span className="font-mono text-indigo-400 bg-gray-700 px-3 py-1 rounded-full text-sm">
                    {selectedCommit?.id}
                  </span>
                </div>
                <p className="text-sm text-gray-400">
                  Author: <span className="font-semibold text-gray-300">{selectedCommit?.author}</span>
                </p>
                <p className="text-sm text-gray-400">
                  Date: <span className="text-gray-300">{selectedCommit?.timestamp}</span>
                </p>
                {selectedCommit?.parents.length > 0 && (
                  <p className="text-sm text-gray-400 mt-1">
                    Parents: <span className="font-mono text-gray-300">{selectedCommit.parents.join(', ')}</span>
                  </p>
                )}
              </div>

              {/* Files Changed List */}
              <div className="bg-gray-800 p-4 rounded-xl shadow-xl border border-gray-700">
                <h3 className="text-lg font-semibold mb-3 text-indigo-300 flex items-center">
                  <FolderOpen className="w-5 h-5 mr-2" />
                  Files Changed ({selectedCommit?.filesChanged.length || 0})
                </h3>
                <div className="file-list pt-2">
                  {selectedCommit?.filesChanged.length > 0 ? (
                    <div className="space-y-1">
                      {selectedCommit.filesChanged.map((file, index) => (
                        <div
                          key={index}
                          className="flex items-center space-x-3 p-2 rounded-md hover:bg-gray-700 transition-colors text-sm text-gray-300 font-mono"
                        >
                          <FileIcon name={file} />
                          <span>{file}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500 text-center py-10">
                      No files changed in this commit, or data is missing.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
