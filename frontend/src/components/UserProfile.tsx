import React from 'react';
import type { TelegramUser } from '../types';

interface UserProfileProps {
  user: TelegramUser | null;
}

export const UserProfile: React.FC<UserProfileProps> = ({ user }) => {
  if (!user) return null;

  const displayName = `${user.first_name}${user.last_name ? ' ' + user.last_name : ''}`;
  const initials = user.first_name.charAt(0).toUpperCase();

  return (
    <div className="card flex items-center gap-4 fade-in">
      <div className="w-12 h-12 rounded-full bg-barber-accent flex items-center 
                      justify-center text-barber-bg font-bold text-lg">
        {user.photo_url ? (
          <img 
            src={user.photo_url} 
            alt={displayName}
            className="w-full h-full rounded-full object-cover"
          />
        ) : (
          initials
        )}
      </div>
      
      <div className="flex-1">
        <h2 className="text-lg font-semibold text-barber-text">
          {displayName}
        </h2>
        {user.username && (
          <p className="text-sm text-barber-muted">
            @{user.username}
          </p>
        )}
      </div>
    </div>
  );
};


