import { LogOut, ShieldCheck } from 'lucide-react';

function GoogleAuthControl({
  authState,
  compact = false,
  googleAuthEnabled,
  onGoogleLogin,
  onGoogleLogout,
}) {
  if (authState.isAuthenticated && authState.user) {
    const identity = typeof window !== 'undefined' ? JSON.parse(window.localStorage.getItem('doer_identity') || 'null') : null;
    const displayName = identity ? `@${identity.handle}` : authState.user.name;

    if (compact) {
      return (
        <div className="google-profile-chip google-profile-chip-compact">
          {authState.user.picture ? (
            <img
              alt={displayName}
              className="google-profile-avatar"
              referrerPolicy="no-referrer"
              src={authState.user.picture}
            />
          ) : (
            <div className="google-profile-avatar google-profile-avatar-fallback">
              {displayName.slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className="google-profile-copy google-profile-copy-compact">
            <strong>{displayName}</strong>
          </div>

          <button
            aria-label="Sign out"
            className="google-signout-button google-signout-button-compact"
            onClick={onGoogleLogout}
            type="button"
          >
            <LogOut size={14} />
          </button>
        </div>
      );
    }

    return (
      <div className="google-profile-chip">
        {authState.user.picture ? (
          <img
            alt={displayName}
            className="google-profile-avatar"
            referrerPolicy="no-referrer"
            src={authState.user.picture}
          />
        ) : (
          <div className="google-profile-avatar google-profile-avatar-fallback">
            {displayName.slice(0, 2).toUpperCase()}
          </div>
        )}

        <div className="google-profile-copy">
          <strong>{displayName}</strong>
          <span>{authState.user.name}</span>
        </div>

        <button
          className="google-signout-button"
          onClick={onGoogleLogout}
          type="button"
        >
          <LogOut size={14} />
          Sign out
        </button>
      </div>
    );
  }

  if (compact) {
    return googleAuthEnabled ? (
      <button
        className="google-auth-compact"
        onClick={() => onGoogleLogin()}
        type="button"
      >
        <ShieldCheck size={14} />
        <span>
          {authState.isAuthenticating
            ? 'Signing in...'
            : authState.isLoading
              ? 'Checking login...'
              : 'Google login'}
        </span>
      </button>
    ) : (
      <button className="google-auth-compact" disabled type="button">
        <ShieldCheck size={14} />
        <span>Google unavailable</span>
      </button>
    );
  }

  return (
    <div className="google-auth-shell">
      <div className="google-auth-head">
        <ShieldCheck size={15} />
        <span>Secure Google login</span>
      </div>

      {googleAuthEnabled ? (
        <button className="google-signout-button" onClick={() => onGoogleLogin()} type="button">
          Continue with Google
        </button>
      ) : (
        <button className="google-auth-disabled" disabled type="button">
          Google auth not configured
        </button>
      )}

      <p
        className={`google-auth-meta ${authState.error ? 'google-auth-meta-error' : ''}`.trim()}
      >
        {authState.isAuthenticating
          ? 'Verifying Google identity and creating your secure Doer session...'
          : authState.isLoading
            ? 'Checking for an existing signed-in session...'
            : authState.error
              ? authState.error
              : googleAuthEnabled
                ? 'Sign in with the Firebase Google popup, then Doer will restore your session on refresh.'
                : 'Add the Firebase web config in `.env`, then restart the frontend.'}
      </p>
    </div>
  );
}

export default GoogleAuthControl;
