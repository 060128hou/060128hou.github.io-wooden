'use client';
import {useCallback, useEffect, useRef, useState, type KeyboardEvent} from 'react';
import {ChevronLeft, ChevronRight, Pause, Play, PenLine} from 'lucide-react';
import {loadCarvings,type Carving} from '@/lib/zodiac';
import {siteURL} from '@/lib/site-runtime';
import {CarvingViewer} from './CarvingViewer';

const count=12, interval=8000;
const wrap=(n:number)=>(n%count+count)%count;
const reduced=()=>typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ZodiacGallery({useInBrief}:{useInBrief:(entry:Carving)=>void}) {
  const [entries,setEntries]=useState<Carving[]>([]),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  const [turn,setTurn]=useState(0),[playing,setPlaying]=useState(false),[presented,setPresented]=useState('');
  const [inView,setInView]=useState(false),[started,setStarted]=useState(false),[foreground,setForeground]=useState(true);
  const exhibit=useRef<HTMLDivElement>(null),buttons=useRef<(HTMLButtonElement|null)[]>([]);
  const active=wrap(turn),item=entries[active];
  useEffect(()=>{
    let alive=true;
    setError('');
    loadCarvings().then(rows=>{
      if(!alive)return;
      const chosen=new URLSearchParams(location.search).get('zodiac');
      const index=rows.findIndex(row=>row.id===chosen);
      setTurn(index<0?0:index);setPlaying(index<0&&!reduced());setEntries(rows);
    }).catch(()=>{if(alive)setError('木雕样式库暂时没有加载成功。');});
    return ()=>{alive=false;};
  },[attempt]);
  useEffect(()=>{
    if(!entries.length||!exhibit.current)return;
    const update=(visible:boolean)=>{setInView(visible);if(visible)setStarted(true);};
    const observer='IntersectionObserver' in window?new IntersectionObserver(([entry])=>update(entry.isIntersecting),{threshold:.04}):null;
    if(observer)observer.observe(exhibit.current);else update(true);
    const visibility=()=>setForeground(!document.hidden);
    visibility();
    document.addEventListener('visibilitychange',visibility);
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const motionChange=()=>{if(preference.matches)setPlaying(false);};
    preference.addEventListener?.('change',motionChange);
    return ()=>{observer?.disconnect();document.removeEventListener('visibilitychange',visibility);preference.removeEventListener?.('change',motionChange);};
  },[entries]);
  useEffect(()=>{
    if(!playing||!inView||!foreground||presented!==item?.id)return;
    const timer=window.setTimeout(()=>setTurn(t=>t+1),interval);
    return ()=>window.clearTimeout(timer);
  },[playing,inView,foreground,presented,item,turn]);
  const inspect=useCallback(()=>setPlaying(false),[]);
  function select(index:number) {
    setPlaying(false);
    setTurn(t=>{const offset=wrap(index-wrap(t));return t+(offset>6?offset-count:offset);});
  }
  function move(step:number){setPlaying(false);setTurn(t=>t+step);}
  function navigate(event:KeyboardEvent<HTMLButtonElement>,index:number){
    let next=index;
    if(event.key==='ArrowRight'||event.key==='ArrowDown')next=wrap(index+1);
    else if(event.key==='ArrowLeft'||event.key==='ArrowUp')next=wrap(index-1);
    else if(event.key==='Home')next=0;
    else if(event.key==='End')next=count-1;
    else return;
    event.preventDefault();select(next);buttons.current[next]?.focus();
  }
  return <section className="zodiac-library" id="zodiac" aria-labelledby="carvings-heading">
    <div className="zodiac-heading"><div><p className="zodiac-kicker">木雕样式库</p><h2 id="carvings-heading">十二生肖圆雕</h2></div>
      <p>点选钟面切换生肖，拖动木雕可查看各面细节。</p>
    </div>
    {error?<div className="zodiac-error" role="alert">{error}<button className="button" onClick={()=>setAttempt(n=>n+1)}>重新加载</button></div>:
      !item?<p className="zodiac-loading" role="status">正在读取木雕样式…</p>:<>
      <div className="zodiac-exhibit" ref={exhibit}>
        <section className="dial-panel" aria-label="生肖时辰钟">
          <div className="zodiac-clock" role="group" aria-label="十二时辰生肖选择">
            <div className="clock-minutes" aria-hidden="true"/><div className="clock-hours" aria-hidden="true"/>
            <div className="clock-track" aria-hidden="true"/>
            <div className="clock-hand" aria-hidden="true" style={{transform:'rotate('+turn*30+'deg)'}}><i/><b/></div>
            <div className="clock-pivot" aria-hidden="true"/>
            {entries.map((entry,i)=>{
              const theta=i*Math.PI/6;
              return <button key={entry.id} ref={el=>{buttons.current[i]=el;}} className={'clock-position'+(i===active?' chosen':'')}
                style={{left:(50+38.3*Math.sin(theta))+'%',top:(50-38.3*Math.cos(theta))+'%'}}
                aria-label={entry.branch+entry.animal+'，'+entry.time} aria-pressed={i===active} tabIndex={i===active?0:-1}
                onKeyDown={event=>navigate(event,i)} onClick={()=>select(i)}><small>{entry.branch}</small><strong>{entry.animal}</strong></button>;
            })}
          </div>
          <div className="dial-caption"><strong>{item.branch}时</strong><span>{item.time}</span></div>
          <div className="clock-controls"><button aria-label="上一款木雕" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
            <button className="clock-play" onClick={()=>setPlaying(p=>!p)}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?'暂停轮播':'播放轮播'}</button>
            <button aria-label="下一款木雕" onClick={()=>move(1)}><ChevronRight size={18}/></button></div>
        </section>
        <article className="carving-display" aria-labelledby="carving-title">
          <header><span>{item.branch} · {item.animal}</span><h3 id="carving-title">{item.title}</h3></header>
          <CarvingViewer item={item} enabled={started} onInspect={inspect} onPresented={setPresented}/>
          <div className="carving-label"><div className="carving-spec"><span>预览木材</span><strong>{item.wood}</strong></div>
            <div className="carving-spec"><span>建议木坯 · 长 × 宽 × 高</span><strong>{item.blank.join(' × ')} <small>mm</small></strong></div>
            <button className="brief-reference" onClick={()=>{inspect();useInBrief(item);}}><PenLine size={15}/> 加入灵感</button></div>
        </article>
      </div>
      <div className="carving-info" aria-live={playing?'off':'polite'}><p>{item.description}</p><span>成品示意 {item.size.join(' × ')} mm</span></div>
      <div className="carving-index" aria-label="全部十二款木雕">{entries.map((entry,i)=>
        <button key={entry.id} className={i===active?'active':''} aria-pressed={i===active} aria-label={'查看'+entry.title}
          onClick={()=>{select(i);exhibit.current?.scrollIntoView({behavior:reduced()?'instant':'smooth',block:'nearest'});}}>
          <img src={siteURL(entry.cover)} alt="" loading="lazy"/><span><small>{entry.branch}{entry.animal}</small>{entry.title}</span>
        </button>)}</div>
      <p className="carving-note">木坯尺寸含展示模型的预留余量，实际木纹方向、细部强度与刀路需经打样确认。</p>
    </>}
  </section>;
}
