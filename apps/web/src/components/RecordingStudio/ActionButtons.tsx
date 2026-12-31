import React from 'react';

interface ActionButtonsProps {
  recordingTitle: string;
  isSaving: boolean;
  handleDownload: () => void;
  handleSaveSelectedVersions: () => Promise<void>;
  setToastType: (type: 'success' | 'error') => void;
  setToastMessage: (message: string | null) => void;
}

export default function ActionButtons({
  recordingTitle,
  isSaving,
  handleDownload,
  handleSaveSelectedVersions,
  setToastType,
  setToastMessage,
}: ActionButtonsProps) {
  const hasTitle = recordingTitle.trim().length > 0;

  return (
    <>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={handleDownload}
          className="voisss-btn-primary flex-1"
        >
          Download audio
        </button>
        <button
          type="button"
          onClick={async () => {
            if (!hasTitle) {
              setToastType('error');
              setToastMessage('Please enter a recording title');
              return;
            }

            try {
              await handleSaveSelectedVersions();
            } catch (error) {
              console.error('Failed to save:', error);
              setToastType('error');
              const errorMessage = error instanceof Error ? error.message : 'Failed to save recording';
              setToastMessage(errorMessage);
            }
          }}
          disabled={isSaving || !hasTitle}
          className={`flex-1 rounded-lg px-4 py-3 font-medium transition-all duration-200 ${
            isSaving || !hasTitle
              ? 'cursor-not-allowed bg-gray-600 text-gray-400'
              : 'bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-500 hover:to-blue-600'
          }`}
        >
          {isSaving ? 'Saving…' : 'Save selected versions'}
        </button>
      </div>
      <p className="mt-3 text-center text-xs leading-relaxed text-gray-500">
        Saving pins audio to public IPFS and anchors provenance from your connected wallet. IPFS availability is content-addressed, not private access control. Marketplace listing is optional and uses the same wallet for ownership and license control.
      </p>
    </>
  );
}
