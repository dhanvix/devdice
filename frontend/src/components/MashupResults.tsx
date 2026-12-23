import React, { useState } from 'react';
import { MashupResponse } from '../types';
import APICard from './APICard';
import IdeaDisplay from './IdeaDisplay';
import CodePreview from './CodePreview';
import UILayoutDisplay from './UILayoutDisplay';
import DownloadButton from './DownloadButton';
import OpenEditorButton from './OpenEditorButton';
import RegenerateButton from './RegenerateButton';
import { CustomGenerateButton } from './CustomGenerateButton';
import { FAQ } from './FAQ';
import { LightbulbIcon, ServerIcon, CodeIcon, PaletteIcon, HelpCircleIcon } from './Icons';
import { deployProject, getDeployFiles } from '../services/api.service';
import './MashupResults.css';

interface MashupResultsProps {
  mashupData: MashupResponse;
  onDownload: () => void;
  onRegenerate: () => void;
  onCustomGenerate: (apiIds: string[]) => void;
  onOpenEditor?: () => void;
  onBack?: () => void;
  isDownloading?: boolean;
  downloadSuccess?: boolean;
}

/**
 * MashupResults Component
 * Main results container that displays all mashup generation results
 * 
 * Displays:
 * - Three selected APIs with metadata using APICard components
 * - App idea with name, description, features, rationale
 * - Code preview with folder structure and snippets
 * - UI layout suggestions with screens, components, flow
 * - Download and Regenerate buttons
 * 
 * Requirements: 1.5, 8.4, 9.1, 9.2
 */
const MashupResults: React.FC<MashupResultsProps> = ({
  mashupData,
  onDownload,
  onRegenerate,
  onCustomGenerate,
  onOpenEditor,
  isDownloading = false,
  downloadSuccess = false,
}) => {
  // Deploy state
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployModal, setDeployModal] = useState<{
    liveUrl: string;
    qrCodeUrl: string;
    deployId: string;
  } | null>(null);
  const [deployError, setDeployError] = useState<string | null>(null);

  const handleDeploy = async () => {
    setIsDeploying(true);
    setDeployError(null);

    try {
      // Step 1: Generate fully-functioning app files from the backend
      const generatedFiles = await getDeployFiles(mashupData.idea);

      // Step 2: Deploy the generated files to Netlify
      const result = await deployProject(generatedFiles);

      if (result.success) {
        setDeployModal({
          liveUrl: result.liveUrl,
          qrCodeUrl: result.qrCodeUrl,
          deployId: result.deployId,
        });
      } else {
        setDeployError('Deployment failed — check your NETLIFY_AUTH_TOKEN.');
      }
    } catch (err) {
      setDeployError(err instanceof Error ? err.message : 'Deployment failed.');
    } finally {
      setIsDeploying(false);
    }
  };

  return (
    <div className="mashup-results">
      <div className="action-buttons">
        <DownloadButton 
          onClick={onDownload} 
          isDownloading={isDownloading}
          downloadSuccess={downloadSuccess}
        />
        {/* Deploy Live App button */}
        <button
          onClick={handleDeploy}
          disabled={isDeploying}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 24px',
            fontSize: '15px',
            fontWeight: 700,
            color: '#fff',
            background: isDeploying
              ? 'linear-gradient(135deg, #4b5563, #6b7280)'
              : 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
            border: 'none',
            borderRadius: '12px',
            cursor: isDeploying ? 'wait' : 'pointer',
            boxShadow: '0 4px 16px rgba(139, 92, 246, 0.3)',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            if (!isDeploying) {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 6px 24px rgba(139, 92, 246, 0.4)';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 4px 16px rgba(139, 92, 246, 0.3)';
          }}
        >
          {isDeploying ? '⏳ Deploying...' : 'Deploy Live App 🚀'}
        </button>
        {onOpenEditor && (
          <OpenEditorButton onClick={onOpenEditor} />
        )}
        <RegenerateButton onClick={onRegenerate} />
        <CustomGenerateButton onGenerate={onCustomGenerate} />
      </div>

      {/* Deploy error message */}
      {deployError && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          borderRadius: '12px',
          padding: '12px 20px',
          marginBottom: '16px',
          color: '#f87171',
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}>
          <span>❌</span> {deployError}
          <button
            onClick={() => setDeployError(null)}
            style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: '18px' }}
          >×</button>
        </div>
      )}

      {/* Deploy Success Modal */}
      {deployModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.7)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
          onClick={() => setDeployModal(null)}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #1e1b4b, #1a1a2e)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              borderRadius: '24px',
              padding: '40px',
              maxWidth: '480px',
              width: '90%',
              textAlign: 'center',
              position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              onClick={() => setDeployModal(null)}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                color: '#fff',
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >×</button>

            <div style={{ fontSize: '48px', marginBottom: '16px' }}>🚀</div>
            <h2 style={{
              fontSize: '24px',
              fontWeight: 800,
              color: '#fff',
              marginBottom: '8px',
            }}>
              App Deployed Live!
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '24px' }}>
              Your app is now live on the internet.
            </p>

            {/* Live URL */}
            <a
              href={deployModal.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'block',
                padding: '14px 20px',
                background: 'rgba(139, 92, 246, 0.15)',
                border: '1px solid rgba(139, 92, 246, 0.3)',
                borderRadius: '12px',
                color: '#a78bfa',
                fontWeight: 700,
                fontSize: '15px',
                textDecoration: 'none',
                marginBottom: '24px',
                wordBreak: 'break-all',
                transition: 'all 0.2s',
              }}
            >
              🔗 {deployModal.liveUrl}
            </a>

            {/* QR Code */}
            {deployModal.qrCodeUrl && (
              <div style={{ marginBottom: '16px' }}>
                <img
                  src={deployModal.qrCodeUrl}
                  alt="QR Code for deployed app"
                  style={{
                    width: '200px',
                    height: '200px',
                    borderRadius: '16px',
                    border: '3px solid rgba(139, 92, 246, 0.3)',
                    background: '#fff',
                    padding: '8px',
                  }}
                />
                <p style={{
                  color: '#94a3b8',
                  fontSize: '13px',
                  marginTop: '10px',
                  fontWeight: 600,
                }}>
                  📱 Scan to test on phone
                </p>
              </div>
            )}

            <p style={{ color: '#64748b', fontSize: '12px' }}>
              Deploy ID: {deployModal.deployId}
            </p>
          </div>
        </div>
      )}

      {mashupData.idea.problemStatement && (
        <section className="problem-statement-section">
          <h2 className="section-heading">
            <LightbulbIcon size={24} color="#2ecc70" />
            Your Problem Statement
          </h2>
          <div className="problem-statement-card">
            <p className="problem-statement-text">"{mashupData.idea.problemStatement}"</p>

          </div>
        </section>
      )}

      <section className="apis-section">
        <h2 className="section-heading">
          <ServerIcon size={24} color="#2ecc70" />
          Selected APIs for Your Mashup
        </h2>
        <p className="section-description">
          These three APIs have been carefully selected to work together and create something unique.
        </p>
        <div className="apis-grid">
          {mashupData.idea.apis.map((api, index) => (
            <APICard key={api.id} api={api} index={index} />
          ))}
        </div>
      </section>

      <section className="idea-section">
        <h2 className="section-heading">
          <LightbulbIcon size={24} color="#2ecc70" />
          Your Project Concept
        </h2>
        <p className="section-description">
          Here's a complete project idea that combines all three APIs into a functional application.
        </p>
        <IdeaDisplay idea={mashupData.idea} />
      </section>

      <section className="preview-section">
        <h2 className="section-heading">
          <CodeIcon size={24} color="#2ecc70" />
          Code Preview
        </h2>
        <p className="section-description">
          Get a glimpse of the generated code structure and implementation.
        </p>
        <CodePreview codePreview={mashupData.codePreview} />
      </section>

      <section className="layout-section">
        <h2 className="section-heading">
          <PaletteIcon size={24} color="#2ecc70" />
          UI Layout Suggestions
        </h2>
        <p className="section-description">
          Recommended screens and components to build your user interface.
        </p>
        <UILayoutDisplay uiLayout={mashupData.uiLayout} />
      </section>

      <section className="faq-section">
        <h2 className="section-heading">
          <HelpCircleIcon size={24} color="#2ecc70" />
          Frequently Asked Questions
        </h2>
        <p className="section-description">
          Everything you need to know to get started with your project.
        </p>
        <FAQ isOpen={true} onClose={() => {}} inline={true} />
      </section>
    </div>
  );
};

export default MashupResults;
