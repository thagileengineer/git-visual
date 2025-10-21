import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Layers, GitCommit, FileText, Code, Maximize2, Minimize2, FolderOpen, RefreshCw, XCircle, ChevronLeft } from 'lucide-react';

// --- TYPE DEFINITIONS (for clarity) ---
/**
 * @typedef {Object} Commit
 * @property {string} id - Short commit hash (8 chars).
 * @property {string} fullId - Full commit hash.
 * @property {string} message - Commit message subject.
 * @property {string} author - Commit author name.
 * @property {string} timestamp - Formatted commit date/time.
 * @property {string[]} parents - Short hash of parent commits.
 * @property {string[]} filesChanged - List of file paths changed in the commit.
 */

// --- UTILITY FUNCTIONS ---

/**
 * Parses the raw output from a specially formatted `git log` command.
 * Command expected: git log --pretty=format:'%H|%P|%an|%ad|%s' --name-only
 *
 * @param {string} rawLog The raw text output from the git log command.
 * @returns {Commit[]} An array of parsed commit objects.
 */
const parseGitLog = (rawLog) => {
  const commits = [];
  const lines = rawLog.trim().split('\n');

  // Regex to match the custom format: HASH|PARENTS|AUTHOR|DATE|MESSAGE
  const commitHeaderRegex = /([a-f0-9]{40})\|([a-f0-9\s]*)\|([^|]+)\|([^|]+)\|(.*)/;

  /** @type {Commit | null} */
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
        parents: parentsString.trim().split(/\s+/).filter(p => p),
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
  return commits.reverse();
};

// --- COMPONENTS ---

const FileIcon = ({ name }) => {
  const ext = name.split('.').pop().toLowerCase();
  switch (ext) {
    case 'md':
    case 'txt':
      return <FileText className="w-4 h-4 text-gray-400" />;
    case 'jsx':
    case 'js':
    case 'ts':
    case 'tsx':
    case 'json':
    case 'html':
    case 'css':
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
  /** @type {[string | null, Function]} */
  const [selectedCommitId, setSelectedCommitId] = useState(null);
  /** @type {[string | null, Function]} */
  const [selectedFile, setSelectedFile] = useState(null); // NEW: State for selected file path
  const [rawDiff, setRawDiff] = useState(''); // NEW: State for raw diff content
  const [diffLoading, setDiffLoading] = useState(false); // NEW: State for diff loading
  const [isInputExpanded, setIsInputExpanded] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [repoPath, setRepoPath] = useState('');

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

  // Handler for commit selection
  const handleCommitSelect = useCallback((commitId) => {
    setSelectedCommitId(commitId);
    setSelectedFile(null); // IMPORTANT: Reset selected file when commit changes
    setRawDiff(''); // Clear previous diff
  }, []);

  // Handler for file selection
  const handleFileSelect = useCallback((filePath) => {
    setSelectedFile(filePath);
    setRawDiff('');
  }, []);

  const GIT_COMMAND = "git log --pretty=format:'%H|%P|%an|%ad|%s' --name-only";
  const BACKEND_URL = "http://localhost:3000"; // Base URL

  // NEW: Function to fetch the diff from the backend
  const fetchDiff = useCallback(async (commitHash, filePath) => {
    if (!commitHash || !filePath) return;

    setDiffLoading(true);
    setRawDiff('');

    let url = `${BACKEND_URL}/api/diff?commitHash=${commitHash}&filePath=${encodeURIComponent(filePath)}`;
    if (repoPath) {
        url += `&repoPath=${encodeURIComponent(repoPath)}`;
    }

    // --- ADDED LOGGING FOR DEBUGGING CONNECTION ISSUES ---
    console.log(`Attempting to fetch diff from: ${url}`);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP error! Status: ${response.status}. Details: ${errorText.substring(0, 100)}...`);
      }
      const data = await response.text();
      setRawDiff(data);
    } catch (error) {
      console.error('Diff fetch error:', error);
      setRawDiff(`[ERROR FETCHING DIFF]: ${error.message}`);
    } finally {
      setDiffLoading(false);
    }
  }, [repoPath]);

  // Effect to trigger diff fetching when commit or file changes
  useEffect(() => {
    if (selectedCommit && selectedFile) {
      fetchDiff(selectedCommit.fullId, selectedFile);
    }
  }, [selectedCommit, selectedFile, fetchDiff]);


  const fetchCommits = async () => {
    setIsLoading(true);
    setFetchError(null);
    setRawLog('');

    let url = `${BACKEND_URL}/api/commits`;
    if (repoPath) {
        url += `?repoPath=${encodeURIComponent(repoPath)}`;
    }

    // --- ADDED LOGGING FOR DEBUGGING CONNECTION ISSUES ---
    console.log(`Attempting to fetch commits from: ${url}`);

    try {
      const response = await fetch(url);
      if (!response.ok) {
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
          line-height: 1.4;
          font-size: 0.875rem; /* text-sm */
        }
        .diff-added { background-color: #064e3b; } /* emerald-900/50 */
        .diff-removed { background-color: #7f1d1d; } /* red-900/50 */
        .diff-line { display: block; padding: 1px 4px; border-radius: 2px; }

        .file-list {
          max-height: calc(100vh - 14rem); /* Adjust based on screen size */
          overflow-y: auto;
        }
        @media (min-width: 1024px) {
            .file-list-lg {
                height: calc(100vh - 12rem);
            }
        }
        textarea {
          min-height: 10rem;
        }
      `}</style>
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
                        To fix: Ensure the Node.js server is updated and running.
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

            {/* Right Columns: Details (Commit Info, Files Changed, Diff Viewer) */}
            <div className="lg:col-span-3 flex flex-col space-y-6">
                {/* 1. Commit Header & Metadata */}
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

                {/* 2. Files Changed List & Diff Viewer Container */}
                <div className="flex-1 min-h-[300px] grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Files Changed List (Column 1) */}
                    <div className="md:col-span-1 bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700 overflow-y-auto">
                        <h3 className="text-lg font-semibold mb-3 text-indigo-300 flex items-center">
                            <FolderOpen className="w-5 h-5 mr-2" />
                            Files Changed ({selectedCommit?.filesChanged.length || 0})
                        </h3>
                        <div className="file-list-compact pt-2">
                        {selectedCommit?.filesChanged.length > 0 ? (
                            <div className="space-y-1">
                            {selectedCommit.filesChanged.map((file, index) => (
                                <div
                                key={index}
                                className={`flex items-center space-x-3 p-2 rounded-md transition-colors text-sm font-mono cursor-pointer ${
                                    selectedFile === file ? 'bg-indigo-700 ring-1 ring-indigo-400' : 'hover:bg-gray-700 text-gray-300'
                                }`}
                                onClick={() => handleFileSelect(file)}
                                >
                                <FileIcon name={file} />
                                <span>{file}</span>
                                </div>
                            ))}
                            </div>
                        ) : (
                            <p className="text-gray-500 text-center py-10">
                            No files changed in this commit.
                            </p>
                        )}
                        </div>
                    </div>

                    {/* Diff Viewer (Columns 2 and 3) */}
                    <div className="md:col-span-2 bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700 flex flex-col">
                        <h3 className="text-lg font-semibold mb-3 text-indigo-300 flex items-center">
                            <ChevronLeft className="w-5 h-5 mr-2" />
                            Diff Viewer: {selectedFile || "Select a File"}
                        </h3>
                        <div className="flex-1 overflow-hidden">
                            {diffLoading ? (
                                <div className="text-center p-12">
                                    <RefreshCw className="w-8 h-8 mx-auto text-indigo-400 animate-spin" />
                                    <p className="text-gray-500 mt-2">Loading diff...</p>
                                </div>
                            ) : selectedFile ? (
                                <pre className="code-display h-full overflow-y-auto">
                                    {rawDiff.split('\n').map((line, index) => {
                                        let className = 'diff-line';
                                        if (line.startsWith('+')) {
                                            className += ' diff-added text-green-200';
                                        } else if (line.startsWith('-')) {
                                            className += ' diff-removed text-red-200';
                                        } else if (line.startsWith('@@')) {
                                            className += ' text-indigo-300 font-bold';
                                        } else {
                                            className += ' text-gray-300';
                                        }
                                        return (
                                            <span key={index} className={className}>
                                                {line}
                                            </span>
                                        );
                                    })}
                                </pre>
                            ) : (
                                <p className="text-gray-500 text-center py-10">
                                    Select a file from the "Files Changed" list to view the code differences.
                                </p>
                            )}
                        </div>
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
