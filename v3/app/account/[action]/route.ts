import {NextResponse,type NextRequest} from 'next/server';
import {chatGPTSignInPath,chatGPTSignOutPath} from '../../chatgpt-auth';

export async function GET(request:NextRequest,{params}:{params:Promise<{action:string}>}) {
  const {action}=await params;
  if(action!=='login'&&action!=='logout')return new Response(null,{status:404});
  const returnTo=request.nextUrl.searchParams.get('return_to')||'/';
  const path=action==='login'?chatGPTSignInPath(returnTo):chatGPTSignOutPath(returnTo);
  return NextResponse.redirect(new URL(path,request.url));
}
