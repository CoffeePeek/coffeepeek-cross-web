import React from 'react';
import Shimmer from './Shimmer';

const ProfileCardSkeleton: React.FC = () => {
  
  const cardBg = 'bg-surface';
  const borderColor = 'border-border';

  return (
    <div className={`${cardBg} border ${borderColor} rounded-block p-6 mb-6`}>
      <div className="flex flex-col md:flex-row gap-6">
        {/* Аватар */}
        <div className="flex-shrink-0">
          <Shimmer width="128px" height="128px" circle />
        </div>

        {/* Инфо */}
        <div className="flex-1">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div className="flex-1">
              <Shimmer width="200px" height="32px" className="mb-2" />
              <Shimmer width="150px" height="20px" />
            </div>
            <div className="flex gap-2">
              <Shimmer width="120px" height="40px" className="rounded-photo" />
            </div>
          </div>

          {/* Статистика */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Shimmer width="100%" height="80px" className="rounded-photo" />
            <Shimmer width="100%" height="80px" className="rounded-photo" />
            <Shimmer width="100%" height="80px" className="rounded-photo" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileCardSkeleton;
