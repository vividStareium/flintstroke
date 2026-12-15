// Development tools only. Build a new executable from Electron's unsigned
// distribution. Never write into node_modules or an existing release.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {basename} from 'node:path'
import {Data,NtExecutable,NtExecutableResource,Resource} from 'resedit'

export const iconSizes=[16,20,24,32,40,48,64,96,128,256]
export function windowsIcon(frames){
  const ico=new Data.IconFile()
  for(const size of iconSizes){
    const png=frames.get(size)
    assert.ok(png&&png.readUInt32BE(16)===size&&png.readUInt32BE(20)===size,'Missing icon frame '+size)
    ico.icons.push({planes:1,bitCount:32,data:new Data.RawIconItem(png,size,size,32)})
  }
  return Buffer.from(ico.generate())
}

export function buildLauncher(source,filename,icon,product,version){
  const pe=NtExecutable.from(readFileSync(source))
  const resources=NtExecutableResource.from(pe)
  const groups=Resource.IconGroupEntry.fromEntries(resources.entries)
  assert.equal(groups.length,1,'Expected a single Electron application icon')
  const {id,lang}=groups[0]
  const icons=Data.IconFile.from(readFileSync(icon)).icons.map(item=>item.data)
  Resource.IconGroupEntry.replaceIconsForResource(resources.entries,id,lang,icons)
  const [info]=Resource.VersionInfo.fromEntries(resources.entries)
  for(const language of info.getAllLanguagesForStringValues()){
    info.setFileVersion(version,language.lang)
    info.setProductVersion(version,language.lang)
    info.setStringValues(language,{
      ProductName:product,FileDescription:product,CompanyName:'',
      OriginalFilename:basename(filename),InternalName:basename(filename,'.exe'),
      ProductVersion:version,FileVersion:version
    })
  }
  info.outputToResourceEntries(resources.entries)
  resources.outputResource(pe)
  return Buffer.from(pe.generate())
}

export function verifyLauncher(launcher,icon,product,version,bin=readFileSync(launcher)){
  const pe=NtExecutable.from(bin)
  const {entries}=NtExecutableResource.from(pe)
  const [group]=Resource.IconGroupEntry.fromEntries(entries)
  const items=group.getIconItemsFromEntries(entries)
  const originals=Data.IconFile.from(readFileSync(icon)).icons
  assert.equal(originals.length,iconSizes.length)
  assert.equal(items.length,iconSizes.length)
  items.forEach((item,i)=>{
    const embedded=Buffer.from(item.bin)
    assert.ok(embedded.equals(Buffer.from(originals[i].data.bin)),'Icon content mismatch')
    assert.equal(embedded.readUInt32BE(16),iconSizes[i])
    assert.equal(embedded.readUInt32BE(20),iconSizes[i])
  })
  const [info]=Resource.VersionInfo.fromEntries(entries)
  const strings=info.getStringValues(info.getAllLanguagesForStringValues()[0])
  assert.equal(strings.OriginalFilename,basename(launcher))
  assert.equal(strings.ProductName,product)
  assert.equal(strings.ProductVersion,version)
  return {product,version,launcher:strings.OriginalFilename,iconSizes}
}
