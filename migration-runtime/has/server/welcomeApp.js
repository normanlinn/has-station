// The iPhone app in the Welcome Emails.
const {esc}=require('./emailTemplate');
const STORE_URL='https://apps.apple.com/us/app/has-station/id6851380263';
const HEADING='margin:26px 0 8px;color:#103660;font-size:17px;font-weight:bold;line-height:1.4';
const BODY='margin:0 0 16px;color:#54749b;font-size:15px;line-height:1.65';
const heading=text=>'<p style="'+HEADING+'">'+esc(text)+'</p>';
const TITLE='Get the iPhone app',SAME='After you set your password, sign in to the app with the same login email and password.';
const ANDROID='There is no Android app yet. On an Android phone, please keep using the website in your browser, as described above.';
// For mailboxes that can open links: the App Store badge under the usual instructions.
const downloadText=()=>`${TITLE}: ${STORE_URL}\n${SAME}\n\nAndroid: ${ANDROID}`;
const downloadHtml=(origin='https://has-station.com')=>'<div style="margin:26px 0 20px;padding:4px 20px 6px;border:1px solid #e0eaf7;border-radius:14px;background:#f5f8fc">'+heading(TITLE).replace('margin:26px','margin:14px')+'<p style="'+BODY+'">'+esc(SAME)+'</p><p style="margin:0 0 16px"><a href="'+STORE_URL+'" style="color:#103660;font-size:15px;font-weight:bold"><img src="'+esc(origin)+'/assets/app-store-badge-en-v1.png" width="150" height="50" alt="Download on the App Store" style="display:block;border:0"></a></p><p style="'+BODY+'"><strong style="color:#103660">Android:</strong> '+esc(ANDROID)+'</p></div>';
module.exports={STORE_URL,heading,downloadText,downloadHtml};
