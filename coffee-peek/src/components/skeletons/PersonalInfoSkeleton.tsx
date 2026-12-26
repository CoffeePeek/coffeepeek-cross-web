import React from 'react';
import Shimmer from './Shimmer';

const PersonalInfoSkeleton: React.FC = () => {
  
  const cardBg = 'bg-[#2D241F]';
  const borderColor = 'border-[#3D2F28]';

  return (
    <div className={`${cardBg} border ${borderColor} rounded-2xl p-6`}>
      <Shimmer width="180px" height="28px" className="mb-4" />
      
      <div className="space-y-4">
        <div>
          <Shimmer width="120px" height="16px" className="mb-2" />
          <Shimmer width="100%" height="40px" className="rounded-xl" />
        </div>
        
        <div>
          <Shimmer width="80px" height="16px" className="mb-2" />
          <Shimmer width="100%" height="40px" className="rounded-xl" />
        </div>
        
        <div>
          <Shimmer width="60px" height="16px" className="mb-2" />
          <Shimmer width="100%" height="100px" className="rounded-xl" />
        </div>
        
        <div>
          <Shimmer width="140px" height="16px" className="mb-2" />
          <Shimmer width="120px" height="20px" />
        </div>
      </div>
    </div>
  );
};

export default PersonalInfoSkeleton;
