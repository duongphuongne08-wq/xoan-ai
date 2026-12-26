import React from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import math from 'remark-math'
import katex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function MathText({text,widgets}:{text:string,widgets:any}){
 return <Markdown skipHtml remarkPlugins={[gfm,math]} rehypePlugins={[[katex,{trust:false,maxSize:20,maxExpand:500,strict:'error'}]]} components={widgets}>{text}</Markdown>
}
