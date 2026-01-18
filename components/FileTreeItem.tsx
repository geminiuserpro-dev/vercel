import React from 'react';
import { FileNode } from '../types';
import { ChevronRight, ChevronDown, FolderIconReal, getFileIcon } from './Icons';

interface FileTreeItemProps {
  node: FileNode;
  depth: number;
  selectedPath: string;
  onSelect: (path: string) => void;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  onContextMenu: (e: React.MouseEvent, path: string, type: 'file' | 'folder') => void;
}

const FileTreeItem: React.FC<FileTreeItemProps> = ({ 
  node, 
  depth, 
  selectedPath, 
  onSelect, 
  expandedFolders, 
  toggleFolder,
  onContextMenu
}) => {
  const isSelected = node.path === selectedPath;
  const isExpanded = expandedFolders.has(node.path);
  const paddingLeft = depth * 12 + 8;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node.type === 'folder') {
      toggleFolder(node.path);
    } else {
      onSelect(node.path);
    }
  };

  const handleRightClick = (e: React.MouseEvent) => {
    onContextMenu(e, node.path, node.type);
  };

  return (
    <div>
      <div 
        onClick={handleClick}
        onContextMenu={handleRightClick}
        className={`flex items-center gap-1.5 py-1 pr-2 cursor-pointer transition-colors text-xs select-none
          ${isSelected ? 'bg-daytona-100 dark:bg-daytona-600/20 text-daytona-700 dark:text-daytona-300' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'}
        `}
        style={{ paddingLeft: `${paddingLeft}px` }}
      >
        {/* Toggle Icon or Spacer */}
        <span className="w-3 flex-shrink-0 flex items-center justify-center">
          {node.type === 'folder' && (
            isExpanded ? <ChevronDown /> : <ChevronRight />
          )}
        </span>

        {/* File/Folder Icon */}
        <span className="flex-shrink-0">
          {node.type === 'folder' ? (
            <FolderIconReal open={isExpanded} />
          ) : (
            getFileIcon(node.name)
          )}
        </span>

        {/* Name */}
        <span className="truncate">{node.name}</span>
      </div>

      {/* Children */}
      {node.type === 'folder' && isExpanded && node.children && (
        <div>
          {node.children.map(child => (
            <FileTreeItem 
              key={child.path} 
              node={child} 
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              onContextMenu={onContextMenu}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default FileTreeItem;