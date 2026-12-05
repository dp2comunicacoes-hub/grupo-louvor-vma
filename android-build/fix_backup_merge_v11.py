from pathlib import Path
p=Path('android-build/generated/app/src/main/java/br/org/moriah/offline/MainActivity.java')
s=p.read_text(encoding='utf-8')
s=s.replace('Vai substituir os cadastros atuais pelos que estiverem em /sdcard/Moriah/backup-moriah.json. Faça um backup antes.', 'Vai acrescentar e atualizar seus cadastros anteriores, preservando os Congregacionais desta versão. Arquivo: /sdcard/Moriah/backup-moriah.json.')
start=s.index('        void importBackup()throws Exception{')
end=s.index('\n    }\n}',start)
new=r'''        void importBackup()throws Exception{
            File f=backupFile();BufferedReader in=new BufferedReader(new InputStreamReader(new FileInputStream(f),"UTF-8"));StringBuilder b=new StringBuilder();String line;
            while((line=in.readLine())!=null)b.append(line);in.close();
            JSONObject obj=new JSONObject(b.toString());if(!"moriah-android17-1".equals(obj.optString("format"))&&!"moriah-android17-2".equals(obj.optString("format")))throw new Exception("Formato de backup incompatível");
            JSONArray songs=obj.getJSONArray("songs"),weekly=obj.getJSONArray("weekly");if(songs.length()<1)throw new Exception("Backup vazio");
            for(int i=0;i<songs.length();i++){JSONObject entry=songs.getJSONObject(i);entry.getLong("id");entry.getString("type");entry.getString("title");entry.getString("lyrics");}
            SQLiteDatabase db=getWritableDatabase();db.beginTransaction();try{
                HashMap<Long,Long> mapped=new HashMap<Long,Long>();
                for(int i=0;i<songs.length();i++){
                    JSONObject song=songs.getJSONObject(i);
                    long oldId=song.getLong("id");String type=song.getString("type");
                    int number=song.optInt("number",0);String title=song.getString("title");String lyrics=song.getString("lyrics");
                    long newId=-1;
                    if("H".equals(type)){
                        Cursor c=db.rawQuery("SELECT id FROM songs WHERE type='H' AND number=? LIMIT 1",new String[]{String.valueOf(number)});
                        if(c.moveToFirst())newId=c.getLong(0);c.close();
                    }else if("C".equals(type)){
                        Cursor c=db.rawQuery("SELECT id,title FROM songs WHERE type='C'",null);
                        while(c.moveToNext()){
                            if(normalize(c.getString(1)).equals(normalize(title))){newId=c.getLong(0);break;}
                        }c.close();
                        ContentValues value=new ContentValues();value.put("type","C");value.put("number",0);value.put("title",title);value.put("lyrics",lyrics);
                        if(newId>0)db.update("songs",value,"id=?",new String[]{String.valueOf(newId)});
                        else newId=db.insertOrThrow("songs",null,value);
                    }
                    if(newId>0)mapped.put(oldId,newId);
                }
                db.delete("weekly",null,null);
                for(int i=0;i<weekly.length();i++){
                    JSONObject entry=weekly.getJSONObject(i);
                    Long id=mapped.get(entry.getLong("song_id"));
                    if(id!=null)setSlot(db,entry.getInt("pos"),id.longValue());
                }
                JSONArray fav=obj.optJSONArray("favorites");
                if(fav!=null)for(int i=0;i<fav.length();i++){
                    Long id=mapped.get(fav.getLong(i));if(id==null)continue;
                    ContentValues value=new ContentValues();value.put("song_id",id.longValue());
                    db.insertWithOnConflict("favorites",null,value,SQLiteDatabase.CONFLICT_IGNORE);
                }
                db.setTransactionSuccessful();
            }finally{db.endTransaction();}
        }'''
s=s[:start]+new+s[end:]
p.write_text(s,encoding='utf-8')
print('Backup import agora preserva novos Congregacionais.')
