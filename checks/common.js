// checks/common.js
export function checkSuccessResponse(res) {
  return (
    res.status === 200 &&
    res.json().success === true
  );
}