// Phiên thứ mấy nền mất nếu mọi phiên tới đóng cửa ở giá P: MA150 dốc xuống quá 2% trong 20 phiên. 0 = quá 150 phiên.
function life(C,P,cap=150){const n=C.length,at=k=>k<n?C[k]:P;let a=0,b=0;for(let k=n-150;k<n;k++)a+=at(k);for(let k=n-170;k<n-20;k++)b+=at(k);
 for(let j=0;j<cap;j++){a+=P-at(n+j-150);b+=at(n+j-20)-at(n+j-170);if(a/b-1<-.02)return j+1}return 0}
