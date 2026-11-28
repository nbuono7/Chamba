import React, {useEffect,useState} from "react";
import {Image,View,Pressable,Modal,ScrollView} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useApp} from "../state";
import {api} from "../api";
import {Button,Copy} from "../ui";
export function RequestPhotos({jobId}:{jobId:string}) {
 const {token,colors}=useApp();const [urls,setUrls]=useState<string[]>([]);const [error,setError]=useState("");const [selected,setSelected]=useState<string>();const [revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;api<string[]>(`/api/pedidos/${jobId}/fotos`,token).then(r=>{if(active){setUrls(r);setError("");}}).catch(()=>{if(active)setError("No pudimos cargar las fotos.");});return()=>{active=false;};},[jobId,token,revision]);
 return <View style={{gap:12}}>
 {error && <><Copy>{error}</Copy><Button secondary title="Reintentar fotos" onPress={()=>setRevision(n=>n+1)}/></>}
 {!!urls.length && <Copy>Fotos del problema</Copy>}
 <View style={{flexDirection:"row",flexWrap:"wrap",gap:10}}>{urls.map((url,i)=><Pressable key={url} accessibilityRole="button" accessibilityLabel={`Ampliar foto ${i+1}`} onPress={()=>setSelected(url)}><Image source={{uri:url}} style={{width:140,height:110,borderRadius:14}}/></Pressable>)}</View>
 <Modal visible={!!selected} animationType="fade" onRequestClose={()=>setSelected(undefined)}><SafeAreaView style={{flex:1,backgroundColor:colors.background,padding:16}}><Button secondary title="Volver a las fotos" onPress={()=>setSelected(undefined)}/><ScrollView contentContainerStyle={{flexGrow:1}} maximumZoomScale={4}>{selected && <Image source={{uri:selected}} resizeMode="contain" style={{flex:1,minHeight:450}}/>}</ScrollView></SafeAreaView></Modal>
 </View>;
}
