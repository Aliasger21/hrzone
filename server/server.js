require('dotenv').config();
const path=require('path'),fs=require('fs'),http=require('http'),express=require('express'),cors=require('cors'),mongoose=require('mongoose');
const {securityHeaders,rateLimit,mongoSanitize}=require('./middleware/security');
const {seedAll}=require('./seed'),{initLive}=require('./live');
if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32){console.error('Set JWT_SECRET to a random string of at least 32 characters.');process.exit(1);}
const app=express(),server=http.createServer(app),origins=(process.env.CLIENT_URL||'').split(',').map(s=>s.trim()).filter(Boolean);
app.set('trust proxy',1);
app.disable('x-powered-by');app.use(securityHeaders);app.use(cors({origin:origins.length?origins:false}));
app.use(express.json({limit:'1mb'}));app.use(mongoSanitize);
app.use('/api/auth',rateLimit({windowMs:900000,limit:30,standardHeaders:true,legacyHeaders:false}),require('./routes/auth'));
app.use('/api/chat',rateLimit({windowMs:60000,limit:20,standardHeaders:true,legacyHeaders:false}),require('./routes/chat'));
app.use('/api/payments',rateLimit({windowMs:60000,limit:20,standardHeaders:true,legacyHeaders:false}),require('./routes/payments'));
app.use('/api/lab/run',rateLimit({windowMs:60000,limit:25,standardHeaders:true,legacyHeaders:false}));
app.use('/api/coding/:id/submit',rateLimit({windowMs:60000,limit:15,standardHeaders:true,legacyHeaders:false}));
app.get('/api/health',(req,res)=>res.json({ok:true}));for(const [url,file] of Object.entries({roles:'roles',users:'users',courses:'courses',attendance:'attendance',progress:'progress',assessments:'assessments',coding:'coding',site:'site',lab:'lab',classes:'classes'}))app.use('/api/'+url,require('./routes/'+file));app.set('live',initLive(server,origins));
const dist=path.join(__dirname,'..','client','dist');if(fs.existsSync(dist)){app.use(express.static(dist));app.get('*',(req,res,next)=>req.path.startsWith('/api')?next():res.sendFile(path.join(dist,'index.html')));}app.use('/api',(req,res)=>res.status(404).json({message:'Route not found'}));
app.use((err,req,res,next)=>{if(err.name==='ValidationError')return res.status(400).json({message:Object.values(err.errors).map(e=>e.message).join(', ')});if(err.code===11000)return res.status(409).json({message:'Duplicate value: '+Object.keys(err.keyValue||{}).join(', ')});if(err.name==='CastError')return res.status(400).json({message:'Invalid ID'});if(err.status)return res.status(err.status).json({message:err.message});console.error(err);res.status(500).json({message:'Something went wrong on the server'});});
const PORT=process.env.PORT||5000;mongoose.connect(process.env.MONGO_URI||'mongodb://127.0.0.1:27017/hrzone').then(async()=>{console.log('MongoDB connected');await seedAll();server.listen(PORT,'0.0.0.0',()=>{console.log('HR Zone API running on port '+PORT);require('./utils/ai').warmUp();});}).catch(e=>{console.error('MongoDB connection failed',e.message);process.exit(1);});
