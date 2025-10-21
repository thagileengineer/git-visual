import React, { useState, useMemo, useCallback } from 'react';
import { Layers, GitCommit, FileText, Code, Maximize2, Minimize2, FolderOpen } from 'lucide-react';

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
  return commits.reverse();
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

  const commits = useMemo(() => parseGitLog(rawLog), [rawLog]);

  // Set the initial selected commit to the latest one, if available
  React.useEffect(() => {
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


  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 p-4 font-sans antialiased">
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
        .file-list {
          height: 100%;
          max-height: 25rem;
          overflow-y: auto;
        }
        textarea {
          min-height: 10rem;
        }
      `}</style>
      <div className="mx-auto">
        <h1 className="text-3xl font-bold mb-6 text-indigo-400 flex items-center">
          <Layers className="w-8 h-8 mr-3"/>
          Git Log Visualizer
        </h1>

        {/* --- INPUT PANEL --- */}
        <div className="bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700 mb-6 transition-all duration-300">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-xl font-semibold text-indigo-300">
              Paste Your Git Log Output Here
            </h2>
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
              1. Open your terminal in a Git repository folder.
            </p>
            <p className="text-sm text-gray-400 mb-3">
              2. Run the following command and copy the **entire output**:
            </p>
            <div className="code-display text-base mb-4">
              <code>{GIT_COMMAND}</code>
            </div>
            <p className="text-sm text-gray-400 mb-2">
              3. Paste the output below and the visualization will update automatically.
            </p>
            <textarea
              className="w-full p-3 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={rawLog}
              onChange={(e) => setRawLog(e.target.value)}
              placeholder="Paste your git log output here..."
            />
          </div>
        </div>

        {/* --- VISUALIZATION PANEL --- */}
        {commits.length === 0 ? (
          <div className="text-center p-12 bg-gray-800 rounded-xl border border-gray-700">
            <h2 className="text-2xl font-bold text-gray-500">
              No Git Log Data Loaded
            </h2>
            <p className="text-gray-500 mt-2">
              Please run the command above and paste the output to begin exploring your repository.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

            {/* Left Column: Commit Timeline */}
            <div className="lg:col-span-1 bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700 file-list">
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
